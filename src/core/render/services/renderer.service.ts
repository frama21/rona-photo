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

import type { GpuPreference, Renderer } from "@/core/render/types/renderer.types"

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
  preference: GpuPreference
): Promise<Renderer | null> {
  const { LumenRenderer } = await import("./webgl-renderer.service")
  const wantWebGPU = preference === "webgpu" || (preference === "auto" && (await autoPrefersWebGPU()))

  if (wantWebGPU) {
    try {
      const { WebGPURenderer } = await import("./webgpu-renderer.service")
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
      const { detectWebGPU } = await import("./webgpu-support.service")
      return detectWebGPU()
    })()
  }
  return autoDecision
}
