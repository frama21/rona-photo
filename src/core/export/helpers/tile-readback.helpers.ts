import type { Renderer } from "@/core/render/types/renderer.types"
import { flipRowsInPlace } from "@/core/render/helpers/tile-uniforms.helpers"

/**
 * Reads a renderer's last (tile) render as top-down RGBA: 8-bit through the same RGBA8 copy the preview and
 * snapshot use, 16-bit (0–65535) from the float target. WebGL2 reads rows bottom-up; they are flipped here.
 * @param renderer - The renderer that just rendered the tile.
 * @param bitDepth - 8 or 16.
 * @returns The pixels, or null (context lost, or no float readback for 16-bit).
 */
export async function readTilePixels(
  renderer: Renderer,
  bitDepth: 8 | 16
): Promise<Uint8Array | Uint16Array | null> {
  if (bitDepth === 16) {
    const f = await renderer.readFloatRGBA()
    if (!f) return null
    const out = new Uint16Array(f.data.length)
    for (let i = 0; i < out.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, f.data[i])) * 65535)
    flipRowsInPlace(out, f.width, f.height) // readFloatRGBA is bottom-up on both backends
    return out
  }
  const img = await renderer.sampleCleanOutput(Number.POSITIVE_INFINITY)
  if (!img) return null
  const out = new Uint8Array(img.data.buffer)
  if (renderer.backend === "webgl2") flipRowsInPlace(out, img.width, img.height)
  return out
}
