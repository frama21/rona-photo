import type { PixelRect } from "@/core/export/types/source-tile-cache.types"

/**
 * Size of an image after its EXIF orientation is applied (5–8 swap width and height).
 * @param width - Stored width.
 * @param height - Stored height.
 * @param orientation - EXIF orientation 1–8 (anything else = 1).
 * @returns The displayed size.
 */
export function orientedSize(
  width: number,
  height: number,
  orientation: number
): { width: number; height: number } {
  return orientation >= 5 && orientation <= 8 ? { width: height, height: width } : { width, height }
}

/**
 * Places a strip of stored rows (`y0` … `y0 + rows - 1`, full stored width) into the displayed image, as the browser
 * does when it applies EXIF orientation: returns the displayed rectangle the strip covers and its pixels.
 * @param strip - The stored rows, RGBA.
 * @param width - Stored width.
 * @param height - Stored height.
 * @param y0 - First stored row of the strip.
 * @param rows - Rows in the strip.
 * @param orientation - EXIF orientation 1–8.
 * @returns The displayed rectangle and its RGBA pixels (the input itself for orientation 1).
 */
export function orientStrip(
  strip: Uint8Array,
  width: number,
  height: number,
  y0: number,
  rows: number,
  orientation: number
): { rect: PixelRect; pixels: Uint8Array } {
  if (orientation < 2 || orientation > 8) return { rect: { x: 0, y: y0, width, height: rows }, pixels: strip }
  const swap = orientation >= 5
  const flipY = orientation === 3 || orientation === 4 || orientation === 6 || orientation === 7
  const flipX = orientation === 2 || orientation === 3 || orientation === 7 || orientation === 8
  // Stored row y lands on displayed row (1–4) or column (5–8) `line`; stored column x along it at `along`.
  const first = flipY ? height - y0 - rows : y0
  const rect = swap ? { x: first, y: 0, width: rows, height: width } : { x: 0, y: first, width, height: rows }
  const out = new Uint32Array(rect.width * rect.height)
  const src = new Uint32Array(strip.buffer, strip.byteOffset, width * rows)
  for (let r = 0; r < rows; r++) {
    const line = (flipY ? height - 1 - (y0 + r) : y0 + r) - first
    for (let x = 0; x < width; x++) {
      const along = flipX ? width - 1 - x : x
      out[swap ? along * rect.width + line : line * rect.width + along] = src[r * width + x]
    }
  }
  return { rect, pixels: new Uint8Array(out.buffer) }
}
