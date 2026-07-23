/**
 * React hook wiring the Develop viewer canvas to the engine (TDD §5.2/§9.1):
 * rAF-coalesced renders on store changes, retouch pre-compositing, LUT loading,
 * histogram sampling (throttled), CPU fallback when no GPU backend is available.
 *
 * The renderer is created through `createRenderer`, which resolves WebGPU vs
 * WebGL2 from the user's `gpuBackend` preference + capability detection. WebGPU
 * init is async, so creation is a promise; until it resolves the effect renders
 * nothing (no CPU flash), then a version bump kicks the first GPU frame.
 */
import { useEffect, useRef, useState, useCallback } from "react"
import { throttle } from "@shared/lib/debounce"
import type { ImageRecord } from "@entities/image"
import { useAppStore, selectIsMaskingPanelOpen } from "@app/store"
import { createRenderer, type Renderer, type ResolvedBackend } from "./engine/renderer"
import { applyRetouch } from "./engine/retouch"
import { applyAdjustmentsCPU } from "./engine/cpu-renderer"
import { croppedDimensions } from "./engine/crop-math"
import { computeHistogram, samplePixels, type HistogramData } from "./engine/histogram"
import { loadEditBitmap } from "../api/preview-loader"
import { getLutForSettings } from "../api/lut-store"
import { grainSeedFor } from "../api/render-image"

export interface PipelineState {
  /** Attach to the <canvas> that displays the image. */
  canvasRef: (canvas: HTMLCanvasElement | null) => void
  /** Natural (pre-zoom) pixel size of the rendered output. */
  outputSize: { width: number; height: number }
  histogram: HistogramData | null
  loading: boolean
  gpuAvailable: boolean
  /** Backend actually in use for the live preview (null while initialising / CPU). */
  activeBackend: ResolvedBackend | null
}

export function useRenderPipeline(image: ImageRecord | null): PipelineState {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [outputSize, setOutputSize] = useState({ width: 0, height: 0 })
  const [histogram, setHistogram] = useState<HistogramData | null>(null)
  const [loading, setLoading] = useState(false)
  const [gpuAvailable, setGpuAvailable] = useState(true)
  const [activeBackend, setActiveBackend] = useState<ResolvedBackend | null>(null)

  const rendererRef = useRef<Renderer | null>(null)
  const bitmapRef = useRef<ImageBitmap | null>(null)
  const retouchKeyRef = useRef<string>("")
  const lutKeyRef = useRef<string>("")
  const rafRef = useRef<number>(0)
  /** AI mask ids whose bitmaps are loaded or loading (Phase 3). */
  const aiMaskLoadedRef = useRef<Set<string>>(new Set())

  const gpuBackend = useAppStore(s => s.ui.gpuBackend)
  const renderVersion = useAppStore(s => s.editor.renderVersion)
  const beforeAfter = useAppStore(s => s.editor.beforeAfter)
  const activeTool = useAppStore(s => s.editor.activeTool)
  const showMaskOverlay = useAppStore(s => s.editor.showMaskOverlay)
  const activeMaskId = useAppStore(s => s.editor.activeMaskId)
  const suppressMaskOverlay = useAppStore(s => s.editor.suppressMaskOverlay)
  // The red overlay is scoped to the Masking panel being open — on desktop
  // that's the accordion section, on mobile the bottom sheet — same "panel
  // state drives the tool" pattern the Crop grid uses. Shared with the
  // gizmo's own visibility gate in ImageViewer.tsx so both hide together.
  const isMaskingPanelOpen = useAppStore(selectIsMaskingPanelOpen)

  // The sampler is passed in (not a canvas): with a GPU backend we read the
  // clean, overlay-free render target, since the canvas may carry the red mask
  // overlay and would skew the histogram. Async to accommodate WebGPU readback.
  const histogramUpdate = useRef(
    throttle(async (sample: () => Promise<ImageData | null> | ImageData | null) => {
      const pixels = await sample()
      if (pixels) setHistogram(computeHistogram(pixels))
    }, 120)
  )

  const canvasRef = useCallback((el: HTMLCanvasElement | null) => {
    setCanvas(el)
  }, [])

  // (Re)create renderer when the canvas mounts or the backend preference changes.
  useEffect(() => {
    if (!canvas) return
    let disposed = false
    let created: Renderer | null = null
    createRenderer(canvas, gpuBackend).then(renderer => {
      if (disposed) {
        renderer?.dispose()
        return
      }
      created = renderer
      rendererRef.current = renderer
      // Force the source texture + LUT to re-upload into the fresh renderer.
      retouchKeyRef.current = ""
      lutKeyRef.current = ""
      aiMaskLoadedRef.current.clear()
      setGpuAvailable(renderer !== null)
      setActiveBackend(renderer?.backend ?? null)
      useAppStore.setState(s => ({ editor: { ...s.editor, renderVersion: s.editor.renderVersion + 1 } }))
    })
    return () => {
      disposed = true
      created?.dispose()
      rendererRef.current = null
    }
  }, [canvas, gpuBackend])

  // Load bitmap when the image changes
  useEffect(() => {
    let disposed = false
    bitmapRef.current = null
    retouchKeyRef.current = ""
    if (!image) return
    setLoading(true)
    loadEditBitmap(image).then(bitmap => {
      if (disposed) return
      bitmapRef.current = bitmap
      setLoading(false)
      // trigger a render
      useAppStore.setState(s => ({
        editor: { ...s.editor, renderVersion: s.editor.renderVersion + 1 }
      }))
    })
    return () => {
      disposed = true
    }
  }, [image?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Render on every relevant change, coalesced to animation frames
  useEffect(() => {
    if (!canvas || !image) return
    cancelAnimationFrame(rafRef.current)

    rafRef.current = requestAnimationFrame(async () => {
      const renderer = rendererRef.current
      const bitmap = bitmapRef.current
      if (!bitmap) return

      const { editSettings, masks } = useAppStore.getState().editor
      // Guided Upright draws over the uncropped frame (like the crop tool), so
      // its normalized guide coordinates map straight to source coordinates.
      const applyCrop = activeTool !== "crop" && activeTool !== "guided-upright"
      const dims = croppedDimensions(bitmap.width, bitmap.height, editSettings, applyCrop)
      if (canvas.width !== dims.width || canvas.height !== dims.height) {
        canvas.width = dims.width
        canvas.height = dims.height
      }
      setOutputSize(prev =>
        prev.width === dims.width && prev.height === dims.height
          ? prev
          : { width: dims.width, height: dims.height }
      )

      if (renderer && renderer.isAvailable) {
        // Register AI mask bitmaps as they appear (Phase 3)
        for (const mask of masks) {
          if (
            mask.kind.startsWith("ai-") &&
            "bitmapRef" in mask &&
            mask.bitmapRef &&
            !aiMaskLoadedRef.current.has(mask.id)
          ) {
            aiMaskLoadedRef.current.add(mask.id)
            import("@features/masking/api/ai-mask").then(({ loadMaskBitmap }) =>
              loadMaskBitmap(mask.bitmapRef as string).then(bmp => {
                if (bmp && rendererRef.current) {
                  rendererRef.current.setMaskBitmap(mask.id, bmp)
                  useAppStore.setState(s => ({
                    editor: { ...s.editor, renderVersion: s.editor.renderVersion + 1 }
                  }))
                }
              })
            )
          }
        }
        // Retouch spots are baked into the source texture (like Lightroom)
        const retouchKey = JSON.stringify(editSettings.retouch)
        if (retouchKey !== retouchKeyRef.current) {
          retouchKeyRef.current = retouchKey
          renderer.setImage(applyRetouch(bitmap, editSettings.retouch))
        }
        const lutKey = editSettings.lut.enabled ? (editSettings.lut.fileName ?? "") : ""
        if (lutKey !== lutKeyRef.current) {
          lutKeyRef.current = lutKey
          renderer.setLUT(await getLutForSettings(editSettings))
        }
        renderer.render(editSettings, masks, {
          applyCrop,
          showOriginal: beforeAfter,
          // Overlay follows the selected mask, whatever its kind — AI masks
          // have no tool, so gating on the tool used to hide them entirely.
          // Three gates: the "Show overlay" switch (user preference), the
          // Masking panel being open (auto, like the Crop grid), and not
          // mid-drag on a slider (so the live effect is visible while tuning).
          maskOverlayId: showMaskOverlay && isMaskingPanelOpen && !suppressMaskOverlay ? activeMaskId : null,
          // Same seed as export and the thumbnail regenerator (render-image.ts):
          // a shared grain pattern is part of WYSIWYG.
          grainSeed: grainSeedFor(image)
        })
      } else if (!renderer) {
        // Renderer still initialising (async WebGPU) — skip this frame; a version
        // bump on ready will re-render. Only fall to CPU when there is no backend.
        return
      } else {
        // CPU fallback (TDD §14.1): crop + core adjustments
        const ctx = canvas.getContext("2d")
        if (!ctx) return
        const rect =
          applyCrop && editSettings.crop.enabled ? editSettings.crop.rect : { x: 0, y: 0, width: 1, height: 1 }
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
        if (!beforeAfter) {
          const imageData = ctx.getImageData(0, 0, dims.width, dims.height)
          applyAdjustmentsCPU(imageData, editSettings)
          ctx.putImageData(imageData, 0, 0)
        }
      }
      histogramUpdate.current(() =>
        renderer && renderer.isAvailable ? renderer.sampleCleanOutput(256) : samplePixels(canvas, 256)
      )
    })

    return () => cancelAnimationFrame(rafRef.current)
  }, [
    canvas,
    image,
    renderVersion,
    beforeAfter,
    activeTool,
    showMaskOverlay,
    activeMaskId,
    suppressMaskOverlay,
    isMaskingPanelOpen,
    loading
  ])

  return { canvasRef, outputSize, histogram, loading, gpuAvailable, activeBackend }
}
