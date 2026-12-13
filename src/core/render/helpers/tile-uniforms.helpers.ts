import type { TileSpec, TileUniforms } from "@/core/render/types/tile.types"

/**
 * Uniforms that place a render target inside the full frame. With no spec they are the identity (the target is the
 * whole frame and the source is uploaded whole), so a normal render is unchanged.
 * @param spec - The tile, or null for a whole-frame render.
 * @param width - Target width (the whole output when `spec` is null).
 * @param height - Target height.
 * @param bottomUp - True for WebGL2, whose fragment coordinates start at the bottom row.
 * @param sourceWidth - Uploaded source width (used when `spec` is null).
 * @param sourceHeight - Uploaded source height (used when `spec` is null).
 * @returns The uniform values.
 */
export function tileUniforms(
  spec: TileSpec | null,
  width: number,
  height: number,
  bottomUp: boolean,
  sourceWidth = 1,
  sourceHeight = 1
): TileUniforms {
  if (!spec)
    return {
      tile: [0, 0, width, height],
      srcRegion: [0, 0, sourceWidth, sourceHeight],
      srcSize: [sourceWidth, sourceHeight],
      outputWidth: width,
      outputHeight: height
    }
  const { outputWidth: W, outputHeight: H, rect: r, sourceRegion: s } = spec
  return {
    tile: [r.x, bottomUp ? H - (r.y + r.height) : r.y, W, H],
    srcRegion: [s.x, s.y, s.width, s.height],
    srcSize: [spec.sourceWidth, spec.sourceHeight],
    outputWidth: W,
    outputHeight: H
  }
}

/**
 * RGBA8 rows read bottom-up (WebGL `readPixels`) turned top-down, in place.
 * @param px - The pixels.
 * @param width - Row width in pixels.
 * @param height - Row count.
 * @param channels - Values per pixel.
 */
export function flipRowsInPlace(px: Uint8Array | Uint16Array, width: number, height: number, channels = 4): void {
  const row = width * channels
  const tmp = px.slice(0, row)
  for (let y = 0; y < height >> 1; y++) {
    const a = y * row
    const b = (height - 1 - y) * row
    tmp.set(px.subarray(a, a + row))
    px.copyWithin(a, b, b + row)
    px.set(tmp, b)
  }
}
