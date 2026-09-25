/**
 * Framework-free owner of the live preview render (TDD §5.2/§9.1, SDD §6.3). Extracted from the React
 * `useRenderPipeline` hook so the per-frame work — renderer lifecycle, rAF coalescing, retouch/LUT re-upload only when
 * their key changes, AI-mask upload, CPU fallback, throttled histogram — has no React in it and can be unit-tested.
 *
 * The controller never reads a store: everything it needs arrives through `requestRender(getFrame)` and `deps`.
 */
import type { EditSettings } from "@/shared/entities/edit-settings"
import type { Mask } from "@/shared/entities/masks"
import { throttle } from "@/core/helpers"
import { applyAdjustmentsCPU } from "../helpers/cpu-renderer.helper"
import { croppedDimensions } from "../helpers/crop-math.helper"
import { computeHistogram, samplePixels, type HistogramData } from "../helpers/histogram.helper"
import type { ParsedLUT } from "../helpers/lut.helper"
import { createRenderer, type GpuPreference, type Renderer, type ResolvedBackend } from "./renderer.service"
import { applyRetouch } from "../helpers/retouch.helper"

/** Everything one frame needs, read at animation-frame time. */
export interface RenderFrame {
  settings: EditSettings
  masks: Mask[]
  /** false while the crop / guided-upright tool shows the uncropped frame. */
  applyCrop: boolean
  showOriginal: boolean
  maskOverlayId: string | null
  grainSeed: number
}

export interface RenderControllerDeps {
  /** Resolves the 3D LUT for the current settings (null = none). */
  loadLut(settings: EditSettings): Promise<ParsedLUT | null>
  /** Loads a rasterised AI-mask bitmap by reference. */
  loadMaskBitmap(ref: string): Promise<ImageBitmap | null>
  /** Something changed asynchronously (renderer ready, mask bitmap uploaded): a new frame is due. */
  invalidate(): void
  onOutputSize(size: { width: number; height: number }): void
  onHistogram(data: HistogramData): void
  /** Renderer creation finished: `available` false means no GPU backend (CPU path). */
  onBackend(backend: ResolvedBackend | null, available: boolean): void
}

const HISTOGRAM_INTERVAL_MS = 120

export class RenderController {
  private canvas: HTMLCanvasElement | null = null
  private renderer: Renderer | null = null
  private bitmap: ImageBitmap | null = null
  private retouchKey = ""
  private lutKey = ""
  private raf = 0
  /** Bumped by attach/detach so a renderer that resolves after a re-attach is discarded. */
  private generation = 0
  /** AI mask ids whose bitmaps are loaded or loading. */
  private aiMasksRequested = new Set<string>()

  private readonly updateHistogram = throttle(
    async (sample: () => Promise<ImageData | null> | ImageData | null) => {
      const pixels = await sample()
      if (pixels) this.deps.onHistogram(computeHistogram(pixels))
    },
    HISTOGRAM_INTERVAL_MS
  )

  constructor(private readonly deps: RenderControllerDeps) {}

  /**
   * (Re)creates the renderer for `canvas` with the user's backend preference. Safe to call again on any change.
   * @param canvas - The on-screen canvas.
   * @param preference - The GPU backend preference.
   */
  attach(canvas: HTMLCanvasElement, preference: GpuPreference): void {
    this.detach()
    this.canvas = canvas
    const generation = this.generation
    void createRenderer(canvas, preference).then(renderer => {
      if (generation !== this.generation) {
        renderer?.dispose()
        return
      }
      this.renderer = renderer
      // A fresh renderer has no source texture, LUT or mask textures yet.
      this.retouchKey = ""
      this.lutKey = ""
      this.aiMasksRequested.clear()
      this.deps.onBackend(renderer?.backend ?? null, renderer !== null)
      this.deps.invalidate()
    })
  }

  /** Releases the renderer (and cancels any pending frame); the source bitmap is kept. */
  detach(): void {
    this.generation++
    cancelAnimationFrame(this.raf)
    this.renderer?.dispose()
    this.renderer = null
    this.canvas = null
  }

  /**
   * Swaps the working bitmap (null while loading). The retouch bake is redone on the next frame.
   * @param bitmap - The decoded photo, or null.
   */
  setSource(bitmap: ImageBitmap | null): void {
    this.bitmap = bitmap
    this.retouchKey = ""
  }

  /**
   * Coalesces any number of calls in one animation frame into one render; `getFrame` runs at frame time.
   * @param getFrame - Returns the settings and options to render.
   */
  requestRender(getFrame: () => RenderFrame): void {
    cancelAnimationFrame(this.raf)
    this.raf = requestAnimationFrame(() => void this.renderFrame(getFrame))
  }

  /** Cancels a queued frame. */
  cancelPending(): void {
    cancelAnimationFrame(this.raf)
  }

  /** Releases the renderer and the photo. */
  dispose(): void {
    this.detach()
    this.bitmap = null
  }

  /**
   * Renders one frame on the GPU (after baking retouch spots and uploading AI masks), or on the CPU when no GPU backend exists.
   * @param getFrame - Returns the settings and options to render.
   */
  private async renderFrame(getFrame: () => RenderFrame): Promise<void> {
    const canvas = this.canvas
    const bitmap = this.bitmap
    const renderer = this.renderer
    if (!canvas || !bitmap) return

    const frame = getFrame()
    const { settings, masks, applyCrop, showOriginal } = frame
    const dims = croppedDimensions(bitmap.width, bitmap.height, settings, applyCrop)
    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width
      canvas.height = dims.height
    }
    this.deps.onOutputSize({ width: dims.width, height: dims.height })

    if (renderer && renderer.isAvailable) {
      this.requestAiMasks(renderer, masks)
      // Retouch spots are baked into the source texture (like Lightroom).
      const retouchKey = JSON.stringify(settings.retouch)
      if (retouchKey !== this.retouchKey) {
        this.retouchKey = retouchKey
        renderer.setImage(applyRetouch(bitmap, settings.retouch))
      }
      const lutKey = settings.lut.enabled ? (settings.lut.fileName ?? "") : ""
      if (lutKey !== this.lutKey) {
        this.lutKey = lutKey
        renderer.setLUT(await this.deps.loadLut(settings))
      }
      renderer.render(settings, masks, {
        applyCrop,
        showOriginal,
        maskOverlayId: frame.maskOverlayId,
        // Same seed as export and the thumbnail regenerator: a shared grain pattern is part of WYSIWYG.
        grainSeed: frame.grainSeed
      })
    } else if (!renderer) {
      // Renderer still initialising (async WebGPU): skip; `invalidate` on ready re-renders.
      return
    } else {
      this.renderCpu(canvas, bitmap, settings, applyCrop, showOriginal, dims)
    }
    this.updateHistogram(() =>
      renderer && renderer.isAvailable ? renderer.sampleCleanOutput(256) : samplePixels(canvas, 256)
    )
  }

  /**
   * Loads each AI mask's bitmap into the renderer once.
   * @param renderer - The active renderer.
   * @param masks - The photo's masks.
   */
  private requestAiMasks(renderer: Renderer, masks: Mask[]): void {
    for (const mask of masks) {
      if (!mask.kind.startsWith("ai-") || !("bitmapRef" in mask) || !mask.bitmapRef) continue
      if (this.aiMasksRequested.has(mask.id)) continue
      this.aiMasksRequested.add(mask.id)
      void this.deps.loadMaskBitmap(mask.bitmapRef).then(bmp => {
        // The renderer may have been replaced while the bitmap loaded.
        if (bmp && this.renderer === renderer) {
          renderer.setMaskBitmap(mask.id, bmp)
          this.deps.invalidate()
        }
      })
    }
  }

  /**
   * CPU fallback (TDD §14.1): crop + core adjustments.
   * @param canvas - The on-screen canvas.
   * @param bitmap - The decoded photo.
   * @param settings - The develop settings.
   * @param applyCrop - Whether to apply the crop.
   * @param showOriginal - Show the unedited photo.
   * @param dims - Output width and height.
   */
  private renderCpu(
    canvas: HTMLCanvasElement,
    bitmap: ImageBitmap,
    settings: EditSettings,
    applyCrop: boolean,
    showOriginal: boolean,
    dims: { width: number; height: number }
  ): void {
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const rect = applyCrop && settings.crop.enabled ? settings.crop.rect : { x: 0, y: 0, width: 1, height: 1 }
    ctx.drawImage(
      bitmap,
      rect.x * bitmap.width,
      rect.y * bitmap.height,
      rect.width * bitmap.width,
      rect.height * bitmap.height,
      0,
      0,
      dims.width,
      dims.height
    )
    if (!showOriginal) {
      const imageData = ctx.getImageData(0, 0, dims.width, dims.height)
      applyAdjustmentsCPU(imageData, settings)
      ctx.putImageData(imageData, 0, 0)
    }
  }
}
