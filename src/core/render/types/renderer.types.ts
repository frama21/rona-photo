import type { DisplayImage, LinearImage } from "@/core/color/types"
import type { ParsedLUT } from "./lut.types"
import type { EditSettings } from "@/core/entities/edit-settings"
import type { Mask } from "@/core/entities/masks"
import type { TileSpec } from "./tile.types"

/** GPU backend preference (Settings ▸ Performance): auto-detect, or forced. */
export type GpuPreference = "auto" | "webgl2" | "webgpu"

export type ResolvedBackend = "webgl2" | "webgpu"

export interface RenderOptions {
  /** Apply the crop window (false while the crop tool is active). */
  applyCrop: boolean
  /** Show the unedited original (before/after). */
  showOriginal?: boolean
  /** Render a red overlay for this mask id on top of the result. */
  maskOverlayId?: string | null
  /** Stable grain seed (e.g. derived from image id). */
  grainSeed?: number
  /**
   * Tiled export (ADR-0026): the canvas is this tile of a full-frame render and `setImage` holds only the source
   * region it reads; position-dependent effects use full-frame coordinates.
   */
  tile?: TileSpec
  /**
   * Scale of the detail parameters (ADR-0049): sharpening radius, grain size, clarity / noise-reduction blur and
   * mask-refine radius are authored at Develop's 1920 px and multiplied by this. Default 1 (nothing changes).
   */
  detailScale?: number
  /** Output sharpening in percent (export): its own unsharp term whose radius is never scaled. Default 0. */
  outputSharpen?: number
}

export interface Renderer {
  /** The concrete backend this instance runs on. */
  readonly backend: ResolvedBackend
  /** False when the GPU context could not be created — caller uses the CPU path. */
  readonly isAvailable: boolean
  /** A `LinearImage` is a PV2 RAW (linear camera RGB, ADR-0022); anything else is display-referred sRGB. */
  setImage(
    source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData | LinearImage | DisplayImage
  ): void
  setMaskBitmap(maskId: string, source: ImageBitmap | OffscreenCanvas | null): void
  hasMaskBitmap(maskId: string): boolean
  setLUT(lut: ParsedLUT | null): void
  render(settings: EditSettings, masks: Mask[], opts: RenderOptions): void
  /** Downscaled RGBA8 readback of the clean (overlay-free) output, for the histogram. */
  sampleCleanOutput(maxDim?: number): Promise<ImageData | null>
  /**
   * Full-resolution snapshot of the rendered output as an ImageBitmap, for the
   * offscreen thumbnail + export paths. WebGL2 reads its canvas directly; WebGPU
   * must use a GPU-buffer readback (a WebGPU canvas can't be drawImage'd).
   */
  snapshot(): Promise<ImageBitmap | null>
  /** Full-resolution RGBA float readback for 16-bit export (bottom-up rows). */
  readFloatRGBA(): Promise<{ data: Float32Array; width: number; height: number } | null>
  /** Whether this backend can produce a true high-bit-depth readback. */
  supportsHighBitDepth(): boolean
  dispose(): void
}
