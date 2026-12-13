/** Which GPU a number was measured on: a software rasteriser (SwiftShader, llvmpipe) says nothing about real hardware. */

import { SOFTWARE_RENDERER } from "@/core/render/constants/gpu-info.constants"

/**
 * Whether a WebGL renderer string names a software rasteriser.
 * @param renderer - The unmasked renderer string.
 * @returns True for a CPU rasteriser.
 */
export function isSoftwareRenderer(renderer: string): boolean {
  return SOFTWARE_RENDERER.test(renderer)
}

/**
 * The WebGL renderer string and whether it is software, read once from a throwaway OffscreenCanvas (no DOM, so it also runs in a worker). The string identifies a
 * GPU model, not a person; it is the one hardware field the diagnostics bundle carries.
 * @returns The renderer ("unknown" when WebGL or the debug extension is missing) and the software flag.
 */
export function gpuInfo(): { renderer: string; softwareGL: boolean } {
  try {
    const gl = new OffscreenCanvas(1, 1).getContext("webgl2")
    const ext = gl?.getExtension("WEBGL_debug_renderer_info")
    const renderer = gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown"
    return { renderer, softwareGL: isSoftwareRenderer(renderer) }
  } catch {
    return { renderer: "unknown", softwareGL: false }
  }
}
