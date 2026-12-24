import { createRenderer } from "@/core/render/services/renderer.service"
import { hasGeometry, readTilePixels, warpTile } from "@/core/export/helpers"
import { applyAdjustmentsCPU, detailScaleFor } from "@/core/render/helpers"
import { displayToRgba8, linearToDisplayRgba } from "@/core/color/helpers"
import type { EditSettings } from "@/core/entities/edit-settings"
import type { Mask } from "@/core/entities/masks"
import type { Renderer, TileDetail, TileRect, TileSpec } from "@/core/render/types"
import type { ExportBackend, TileRenderer, TileRendererSetup } from "@/core/export/types"

/** A GPU renderer (WebGPU or WebGL2) on its own OffscreenCanvas, rendering one tile at a time. */
class GpuTileRenderer implements TileRenderer {
  readonly backend: ExportBackend
  readonly highBitDepth: boolean

  /**
   * @param renderer - The renderer, already given the LUT and AI masks.
   * @param canvas - Its canvas (resized per tile).
   * @param setup - Source format.
   * @param detail - Output sharpening and the original's size, for the detail scale (ADR-0049).
   */
  constructor(
    private readonly renderer: Renderer,
    private readonly canvas: OffscreenCanvas,
    private readonly setup: TileRendererSetup,
    private readonly detail: TileDetail
  ) {
    this.backend = renderer.backend
    this.highBitDepth = renderer.supportsHighBitDepth()
  }

  /**
   * Uploads a source region: half-floats to a float texture, 8-bit as ImageData (no canvas round trip).
   * @param pixels - The region's bytes.
   * @param rect - Its size.
   */
  setSource(pixels: Uint8Array, rect: TileRect): void {
    if (this.setup.sourceKind !== "rgba8") {
      const data = new Uint16Array(pixels.buffer, pixels.byteOffset, pixels.byteLength / 2)
      const size = { width: rect.width, height: rect.height, data }
      this.renderer.setImage(
        this.setup.sourceKind === "linear"
          ? { kind: "linear", ...size, color: this.setup.color! }
          : { kind: "display", ...size }
      )
      return
    }
    const clamped = new Uint8ClampedArray(
      pixels.buffer,
      pixels.byteOffset,
      rect.width * rect.height * 4
    ) as Uint8ClampedArray<ArrayBuffer>
    this.renderer.setImage(new ImageData(clamped, rect.width, rect.height))
  }

  /**
   * Resizes the target canvas.
   * @param width - Tile width with halo.
   * @param height - Tile height with halo.
   */
  resize(width: number, height: number): void {
    if (this.canvas.width !== width) this.canvas.width = width
    if (this.canvas.height !== height) this.canvas.height = height
  }

  /**
   * Renders one tile.
   * @param settings - Develop settings (output sharpening is passed separately).
   * @param masks - The masks.
   * @param grainSeed - Grain seed.
   * @param spec - Tile placement.
   */
  renderTile(settings: EditSettings, masks: Mask[], grainSeed: number, spec: TileSpec): void {
    // Every tile of one photo sees the same full output and source sizes, so they all get the same scale.
    const detailScale = detailScaleFor(
      { width: spec.outputWidth, height: spec.outputHeight },
      { width: spec.sourceWidth, height: spec.sourceHeight },
      settings,
      true,
      this.detail.fullLongEdge
    )
    this.renderer.render(settings, masks, {
      applyCrop: true,
      grainSeed,
      tile: spec,
      detailScale,
      outputSharpen: this.detail.outputSharpen
    })
  }

  /**
   * Reads the tile back.
   * @param bitDepth - 8 or 16.
   * @returns Top-down RGBA, or null.
   */
  readTile(bitDepth: 8 | 16): Promise<Uint8Array | Uint16Array | null> {
    return readTilePixels(this.renderer, bitDepth)
  }

  /** Frees the GPU resources and the canvases. */
  dispose(): void {
    this.renderer.dispose()
    this.canvas.width = this.canvas.height = 0
  }
}

/**
 * The CPU fallback on tiles: crop, geometry and core adjustments (TDD §14.1: no masks or detail), on a 2D
 * OffscreenCanvas.
 */
class CpuTileRenderer implements TileRenderer {
  readonly backend: ExportBackend = "cpu"
  readonly highBitDepth = false
  private readonly region = new OffscreenCanvas(1, 1)
  private readonly region2d = this.region.getContext("2d")!
  private rect: TileRect = { x: 0, y: 0, width: 1, height: 1 }
  private readonly target = new OffscreenCanvas(1, 1)
  private out: Uint8Array | null = null
  /** The region's RGBA, for the geometry pass. */
  private pixels = new Uint8ClampedArray(0)

  /**
   * @param setup - Source format.
   */
  constructor(private readonly setup: TileRendererSetup) {}

  /**
   * Stores the region as display-referred RGBA8 (linear sources get the as-shot display rendering, as before).
   * @param pixels - The region's bytes.
   * @param rect - Its placement in the source.
   */
  setSource(pixels: Uint8Array, rect: TileRect): void {
    this.rect = rect
    const rgba =
      this.setup.sourceKind === "linear"
        ? linearToDisplayRgba(
            {
              kind: "linear",
              width: rect.width,
              height: rect.height,
              data: new Uint16Array(pixels.buffer, pixels.byteOffset, pixels.byteLength / 2),
              color: this.setup.color!
            },
            this.setup.match
          )
        : this.eightBit(pixels, rect)
    this.pixels = rgba as Uint8ClampedArray<ArrayBuffer>
    this.region.width = rect.width
    this.region.height = rect.height
    this.region2d.putImageData(
      new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, rect.width, rect.height),
      0,
      0
    )
  }

  /**
   * A region of a non-linear source as RGBA8 (display half floats are rounded: the CPU path is 8-bit).
   * @param pixels - The region's bytes.
   * @param rect - Its size.
   * @returns RGBA8 pixels.
   */
  private eightBit(pixels: Uint8Array, rect: TileRect): Uint8ClampedArray {
    if (this.setup.sourceKind === "display")
      return displayToRgba8({ data: new Uint16Array(pixels.buffer, pixels.byteOffset, pixels.byteLength / 2) })
    return new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, rect.width * rect.height * 4)
  }

  /**
   * Resizes the output canvas.
   * @param width - Tile width.
   * @param height - Tile height.
   */
  resize(width: number, height: number): void {
    this.target.width = width
    this.target.height = height
  }

  /**
   * Crops (or, with geometry edits, warps) the source under this tile, then applies the core adjustments.
   * @param settings - Develop settings.
   * @param _masks - Unused on the CPU path.
   * @param _grainSeed - Unused on the CPU path.
   * @param spec - Tile placement.
   */
  renderTile(settings: EditSettings, _masks: Mask[], _grainSeed: number, spec: TileSpec): void {
    const img = hasGeometry(settings) ? warpTile(this.pixels, settings, spec) : this.cropped(settings, spec)
    applyAdjustmentsCPU(img, settings)
    this.out = new Uint8Array(img.data.buffer)
  }

  /**
   * Scales the crop window's part under a tile.
   * @param settings - Develop settings.
   * @param spec - Tile placement.
   * @returns The tile's pixels.
   */
  private cropped(settings: EditSettings, spec: TileSpec): ImageData {
    const crop = settings.crop.enabled ? settings.crop.rect : { x: 0, y: 0, width: 1, height: 1 }
    const kx = (crop.width * spec.sourceWidth) / spec.outputWidth
    const ky = (crop.height * spec.sourceHeight) / spec.outputHeight
    const sx = crop.x * spec.sourceWidth + spec.rect.x * kx - this.rect.x
    const sy = crop.y * spec.sourceHeight + spec.rect.y * ky - this.rect.y
    const ctx = this.target.getContext("2d")!
    ctx.drawImage(
      this.region,
      sx,
      sy,
      spec.rect.width * kx,
      spec.rect.height * ky,
      0,
      0,
      spec.rect.width,
      spec.rect.height
    )
    return ctx.getImageData(0, 0, spec.rect.width, spec.rect.height)
  }

  /**
   * The last tile (8-bit only; 16-bit requests get 8-bit pixels scaled to 16 bits).
   * @param bitDepth - 8 or 16.
   * @returns Top-down RGBA.
   */
  async readTile(bitDepth: 8 | 16): Promise<Uint8Array | Uint16Array | null> {
    if (!this.out || bitDepth === 8) return this.out
    const wide = new Uint16Array(this.out.length)
    for (let i = 0; i < wide.length; i++) wide[i] = this.out[i] * 257
    return wide
  }

  /** Frees the canvases. */
  dispose(): void {
    this.region.width = this.region.height = 0
    this.target.width = this.target.height = 0
    this.out = null
  }
}

/**
 * Creates a tile renderer on one backend and uploads the per-photo state (LUT, AI masks) once.
 * @param backend - WebGPU, WebGL2 or CPU.
 * @param setup - Source format, LUT and AI mask bitmaps.
 * @param detail - Output sharpening and the original's size (defaults: none, the source's own size).
 * @returns The renderer, or null when that backend cannot start here.
 */
export async function createTileRenderer(
  backend: ExportBackend,
  setup: TileRendererSetup,
  detail?: TileDetail
): Promise<TileRenderer | null> {
  if (backend === "cpu") return new CpuTileRenderer(setup)
  const canvas = new OffscreenCanvas(1, 1)
  const renderer = await createRenderer(canvas, backend)
  if (!renderer || !renderer.isAvailable || renderer.backend !== backend) {
    renderer?.dispose()
    return null
  }
  renderer.setLUT(setup.lut)
  for (const { id, bitmap } of setup.aiMaskBitmaps) renderer.setMaskBitmap(id, bitmap)
  return new GpuTileRenderer(renderer, canvas, setup, detail ?? { outputSharpen: 0 })
}
