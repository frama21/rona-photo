/**
 * Separable area averaging, streamed one source row at a time. React-free and worker-safe.
 */

/**
 * Streams the source one row at a time into per-output-pixel area sums (un-normalised), pausing after every source row
 * so a caller can either run it straight through or hand the main thread back in between.
 * @param averageRow - Writes source row `y`, summed horizontally per output column, into `row` (`ow * 3` floats).
 * @param height - Source height.
 * @param ow - Output width.
 * @param oh - Output height.
 * @param acc - Receives the RGB sums per output pixel (`ow * oh * 3`); multiply by `1 / (sx * sy)` to normalise.
 */
export function* averageRows(
  averageRow: (y: number, row: Float32Array) => void,
  height: number,
  ow: number,
  oh: number,
  acc: Float32Array
): Generator<void> {
  const sy = height / oh
  const row = new Float32Array(ow * 3)
  for (let y = 0; y < height; y++) {
    averageRow(y, row)
    for (let oy = Math.floor(y / sy); oy < oh && oy * sy < y + 1; oy++) {
      const w = Math.min(y + 1, (oy + 1) * sy) - Math.max(y, oy * sy)
      if (w <= 0) continue
      const base = oy * ow * 3
      for (let i = 0; i < ow * 3; i++) acc[base + i] += row[i] * w
    }
    yield
  }
}

/**
 * The row average of LibRaw's packed 16-bit pixels, decoded through a table: the hot loop of opening a RAW, so the
 * column weights are worked out once and nothing is called per sample. Every partial sum is rounded to 32 bits, as when
 * it is kept in a `Float32Array`.
 * @param src - The packed pixels.
 * @param width - Source width.
 * @param colors - Channels per source pixel (3, or 1 for monochrome).
 * @param lut - 16-bit code → linear value.
 * @param ow - Output width.
 * @returns The row average for {@link averageRows}.
 */
export function packedRowAverage(
  src: Uint16Array,
  width: number,
  colors: number,
  lut: Float32Array,
  ow: number
): (y: number, row: Float32Array) => void {
  const sx = width / ow
  const starts = new Uint32Array(ow + 1)
  const first = new Uint32Array(ow)
  const weights: number[] = []
  for (let ox = 0; ox < ow; ox++) {
    const x0 = ox * sx
    const x1 = x0 + sx
    first[ox] = Math.floor(x0)
    for (let x = first[ox]; x < Math.min(Math.ceil(x1), width); x++)
      weights.push(Math.min(x + 1, x1) - Math.max(x, x0))
    starts[ox + 1] = weights.length
  }
  const w = Float64Array.from(weights)
  const g = colors === 3 ? 1 : 0
  const b = colors === 3 ? 2 : 0
  const { fround } = Math
  return (y, row) => {
    const line = y * width
    for (let ox = 0; ox < ow; ox++) {
      let p = (line + first[ox]) * colors
      let red = 0
      let green = 0
      let blue = 0
      for (let i = starts[ox]; i < starts[ox + 1]; i++, p += colors) {
        red = fround(red + lut[src[p]] * w[i])
        green = fround(green + lut[src[p + g]] * w[i])
        blue = fround(blue + lut[src[p + b]] * w[i])
      }
      row[ox * 3] = red
      row[ox * 3 + 1] = green
      row[ox * 3 + 2] = blue
    }
  }
}
