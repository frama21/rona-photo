/**
 * Coarse 90° image orientation (geometry.orientation, quarter-turns clockwise).
 *
 * Rather than teach every renderer + the shader about quarter turns, we bake the
 * rotation into the *source* the renderer samples. Feeding a pre-rotated canvas
 * to `setImage()` keeps every downstream calculation — crop rect, aspect,
 * histogram, export — automatically correct, since they all read the source's
 * dimensions. Rotation is applied after retouch so healed spots turn with the
 * content.
 */

export type Orientation = 0 | 1 | 2 | 3

type AnySource = ImageBitmap | HTMLCanvasElement | OffscreenCanvas
type AnyCanvas = HTMLCanvasElement | OffscreenCanvas

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

function makeCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height)
  const c = document.createElement("canvas")
  c.width = width
  c.height = height
  return c
}

/** Output size after applying `o` quarter-turns (odd turns swap width/height). */
export function orientedSize(width: number, height: number, o: Orientation): { width: number; height: number } {
  return o % 2 === 1 ? { width: height, height: width } : { width, height }
}

/**
 * Returns `source` rotated by `o` quarter-turns clockwise. `o === 0` returns the
 * source untouched (no allocation).
 */
export function orientSource(source: AnySource, o: Orientation): AnySource {
  if (o === 0) return source
  const { width, height } = orientedSize(source.width, source.height, o)
  const canvas = makeCanvas(width, height)
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
  if (!ctx) return source
  ctx.translate(width / 2, height / 2)
  ctx.rotate((o * Math.PI) / 2)
  ctx.drawImage(source as CanvasImageSource, -source.width / 2, -source.height / 2)
  return canvas
}

/**
 * Transforms a normalized crop rect so it keeps framing the same content after
 * a single 90° turn. `dir` is +1 for clockwise (rotate right), -1 for
 * counter-clockwise (rotate left).
 */
export function rotateCropRect(rect: Rect, dir: 1 | -1): Rect {
  const { x, y, width, height } = rect
  return dir === 1
    ? { x: 1 - (y + height), y: x, width: height, height: width }
    : { x: y, y: 1 - (x + width), width: height, height: width }
}

/** Next orientation after turning `dir` (clockwise = +1), wrapped to 0..3. */
export function nextOrientation(current: Orientation, dir: 1 | -1): Orientation {
  return ((((current + dir) % 4) + 4) % 4) as Orientation
}
