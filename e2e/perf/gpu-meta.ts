import type { Browser } from "@playwright/test"

/**
 * The WebGL renderer the browser really uses, and whether it is a software rasteriser, so a perf file records what its
 * numbers were measured on instead of assuming it (audit F-17: nothing here has been measured on a real GPU).
 * @param browser - The browser.
 * @returns The unmasked renderer string and the software flag.
 */
export async function gpuMeta(browser: Browser): Promise<{ gpuRenderer: string; softwareGL: boolean }> {
  const page = await browser.newPage()
  try {
    const renderer = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2")
      const ext = gl?.getExtension("WEBGL_debug_renderer_info")
      return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown"
    })
    return { gpuRenderer: renderer, softwareGL: /swiftshader|llvmpipe|softpipe|software/i.test(renderer) }
  } finally {
    await page.close()
  }
}
