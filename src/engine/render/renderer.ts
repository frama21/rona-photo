/**
 * Backend-agnostic renderer contract (TDD §5.2). Two implementations satisfy it:
 * `LumenRenderer` (WebGL2, synchronous) and `WebGPURenderer` (WGSL, async device
 * init). A factory resolves the backend from the user's preference + capability
 * detection, always falling back to WebGL2 so a WebGPU failure is never fatal.
 *
 * Readbacks are async in the interface because WebGPU maps a GPU buffer to read
 * it; the WebGL2 implementation wraps its synchronous readPixels in a resolved
 * promise so callers share one code path.
 */
import type { EditSettings } from "@engine/domain/edit-settings"
import type { Mask } from "@engine/domain/masks"
import type { ParsedLUT } from "./lut"

/** GPU backend preference (Settings ▸ Performance): auto-detect, or forced. */
export type GpuPreference = "auto" | "webgl2" | "webgpu"
/** @deprecated alias kept while callers migrate; use GpuPreference. */
export type GpuBackend = GpuPreference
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
}

export interface Renderer {
  /** The concrete backend this instance runs on. */
  readonly backend: ResolvedBackend
  /** False when the GPU context could not be created — caller uses the CPU path. */
  readonly isAvailable: boolean
  setImage(source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas): void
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

/**
 * Creates the best available renderer for a canvas given the user's preference.
 * WebGPU init is async; WebGL2 is synchronous but wrapped so the factory has one
 * async signature. Returns null only when neither backend can initialise (the
 * caller then uses the CPU fallback).
 * @param canvas - The canvas to draw into.
 * @param preference - `auto`, `webgpu` or `webgl2`.
 * @returns The renderer, or null.
 */
export async function createRenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  preference: GpuBackend
): Promise<Renderer | null> {
  const { LumenRenderer } = await import("./webgl-renderer")
  const wantWebGPU = preference === "webgpu" || (preference === "auto" && (await autoPrefersWebGPU()))

  if (wantWebGPU) {
    try {
      const { WebGPURenderer } = await import("./webgpu-renderer")
      const gpu = new WebGPURenderer(canvas)
      await gpu.ready()
      if (gpu.isAvailable) return gpu
      gpu.dispose()
    } catch {
      // fall through to WebGL2
    }
    if (preference === "webgpu") {
      // Explicit WebGPU request failed — still fall back so rendering works.
    }
  }

  const gl = new LumenRenderer(canvas)
  return gl.isAvailable ? gl : null
}

// --- Auto-selection ---------------------------------------------------------

let autoDecision: Promise<boolean> | null = null

/**
 * Cached one-time decision for `auto`: prefer WebGPU when the device supports it.
 * @returns True when WebGPU should be used.
 */
function autoPrefersWebGPU(): Promise<boolean> {
  if (!autoDecision) {
    autoDecision = (async () => {
      const { detectWebGPU } = await import("./webgpu-support")
      return detectWebGPU()
    })()
  }
  return autoDecision
}
