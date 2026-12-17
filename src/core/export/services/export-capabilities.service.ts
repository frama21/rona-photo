import type { ExportBackend, ExportCapabilities, ExportProfile, PhotoExportJob } from "@/core/export/types"
import { webgpuRequiredLimits } from "@/core/render/helpers"

/**
 * Probes the GPU backends available in this (worker) context and merges them with the main-thread hints.
 * Every probe is best-effort: a failing one just reports that backend as missing.
 * @param hints - Pointer/iOS hints from the main thread.
 * @returns The device's export capabilities.
 */
export async function detectExportCapabilities(
  hints: Pick<ExportCapabilities, "coarsePointer" | "isIOS">
): Promise<ExportCapabilities> {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const caps: ExportCapabilities = {
    ...hints,
    deviceMemoryGB: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    webgpu: null,
    webgl2: null,
    workerWebgl2: false
  }
  try {
    const adapter = nav.gpu ? await nav.gpu.requestAdapter() : null
    if (adapter) {
      const l = webgpuRequiredLimits(adapter.limits)
      caps.webgpu = { maxTextureDimension2D: l.maxTextureDimension2D ?? 8192, maxBufferSize: l.maxBufferSize ?? 0 }
    }
  } catch {
    // No WebGPU.
  }
  try {
    const gl = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, 1).getContext("webgl2") : null
    if (gl) {
      caps.workerWebgl2 = true
      caps.webgl2 = {
        maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
        maxRenderbufferSize: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number
      }
      gl.getExtension("WEBGL_lose_context")?.loseContext()
    }
  } catch {
    // No WebGL2 in this context.
  }
  return caps
}

/**
 * The backends to try, honouring the user's GPU preference (a forced WebGL2 skips WebGPU).
 * @param profile - The device profile.
 * @param pref - Settings ▸ Performance GPU backend.
 * @returns Backends, best first.
 */
export function backendsFor(profile: ExportProfile, pref: PhotoExportJob["gpuBackend"]): ExportBackend[] {
  return pref === "webgl2" ? profile.backends.filter(b => b !== "webgpu") : profile.backends
}
