/**
 * From a decoder's {@link Raster} to what the renderer takes: orientation, colour conversion to sRGB, half floats and
 * area averaging. React-free and worker-safe.
 */

import { RASTER_FORMATS } from "@/core/codecs/decode/constants"
import type { Raster, RasterFormat, RasterReader } from "@/core/codecs/decode/types"
import { HALF_ONE } from "@/core/color/constants"
import { applyMat3, createHalfEncoder, linearToSrgb } from "@/core/color/helpers"
import { areaAverageRows } from "@/core/color/helpers"
import type { DisplayImage } from "@/core/color/types"
import { clamp01 } from "@/core/helpers"
import { fileExtension } from "./formats.helpers"

/**
 * The raster decoder of a file name.
 * @param fileName - The file name.
 * @returns The format, or null.
 */
export function rasterFormat(fileName: string): RasterFormat | null {
  const ext = fileExtension(fileName)
  return Object.hasOwn(RASTER_FORMATS, ext) ? RASTER_FORMATS[ext] : null
}

/**
 * Whether a HEIF file can hold more than 8 bits, from its HEVC configuration boxes, so an ordinary 8-bit photo never
 * pays for a decoder. A file without such a box (AV1, uncompressed) counts as possible.
 * @param bytes - The file's bytes.
 * @returns False only when every HEVC image in the file is 8-bit.
 */
export function mayBeHighBitHeif(bytes: Uint8Array): boolean {
  let found = false
  for (let i = bytes.indexOf(0x68); i >= 0 && i + 22 < bytes.length; i = bytes.indexOf(0x68, i + 1)) {
    // "hvcC": bitDepthLumaMinus8 is the low 3 bits of byte 17 of the record.
    if (bytes[i + 1] !== 0x76 || bytes[i + 2] !== 0x63 || bytes[i + 3] !== 0x43) continue
    if (bytes[i + 21] & 7) return true
    found = true
  }
  return !found
}

/**
 * The stored pixel behind a display pixel, for an EXIF orientation.
 * @param o - Orientation 1 to 8.
 * @param w - Stored width.
 * @param h - Stored height.
 * @returns Index of the stored pixel for display position (x, y): `base + x * dx + y * dy`.
 */
function orientationSteps(o: number, w: number, h: number): { base: number; dx: number; dy: number } {
  const right = w - 1
  const bottom = (h - 1) * w
  const steps: Record<number, [number, number, number]> = {
    2: [right, -1, w],
    3: [bottom + right, -1, -w],
    4: [bottom, 1, -w],
    5: [0, w, 1],
    6: [bottom, -w, 1],
    7: [bottom + right, -w, -1],
    8: [right, w, -1]
  }
  const [base, dx, dy] = steps[o] ?? [0, 1, w]
  return { base, dx, dy }
}

/**
 * A reader of a raster as sRGB-encoded values, clamped to 0..1, with straight (not premultiplied) colour; a fully
 * transparent pixel reads as black, as it comes out of a canvas.
 * @param raster - The decoder's pixels. An unknown colour space is read as sRGB.
 * @returns The reader, in display orientation.
 */
export function rasterReader(raster: Raster): RasterReader {
  const { data, channels, stride, max, inverted, color } = raster
  const turned = raster.orientation >= 5 && raster.orientation <= 8
  const width = turned ? raster.height : raster.width
  const height = turned ? raster.width : raster.height
  const { base, dx, dy } = orientationSteps(raster.orientation, raster.width, raster.height)
  const gap = stride - raster.width * channels
  const grey = channels < 3
  const alphaAt = raster.alpha ? (grey ? 1 : 3) : 0
  const premultiplied = raster.alpha === "premultiplied"
  const floats = data instanceof Float32Array
  // Integer data: the curves are read from a table, one entry per code.
  const luts =
    color && !floats
      ? color.curves.map(curve =>
          Float32Array.from({ length: max + 1 }, (_, v) => curve(inverted ? 1 - v / max : v / max))
        )
      : null
  /** Alpha of the pixel being read: what a premultiplied sample is divided by. */
  let opacity = 1
  /**
   * A colour sample in the file's own units, without premultiplication.
   * @param i - Sample index.
   * @returns The value.
   */
  const stored = (i: number): number => {
    if (!premultiplied) return data[i]
    const value = Math.min(max, data[i] / opacity)
    return floats ? value : Math.round(value)
  }
  /**
   * A sample as 0..1.
   * @param i - Sample index.
   * @returns The value.
   */
  const sample = (i: number): number => {
    const v = clamp01(stored(i) / max || 0)
    return inverted ? 1 - v : v
  }
  /**
   * The linear value of a sample.
   * @param i - Sample index.
   * @param ch - Channel.
   * @returns The value.
   */
  const linear = (i: number, ch: number): number =>
    luts ? luts[ch][Math.min(stored(i), max)] : color!.curves[ch](sample(i))

  return {
    width,
    height,
    row(y, out, alpha) {
      for (let x = 0, p = base + y * dy; x < width; x++, p += dx) {
        const at = p * channels + (gap ? Math.floor(p / raster.width) * gap : 0)
        const g = grey ? at : at + 1
        const b = grey ? at : at + 2
        opacity = alphaAt ? clamp01(data[at + alphaAt] / max || 0) : 1
        if (alpha) alpha[x] = opacity
        if (opacity === 0) {
          out.fill(0, x * 3, x * 3 + 3)
          continue
        }
        if (!color) {
          out[x * 3] = sample(at)
          out[x * 3 + 1] = sample(g)
          out[x * 3 + 2] = sample(b)
          continue
        }
        let rgb: [number, number, number] = [linear(at, 0), linear(g, 1), linear(b, 2)]
        if (color.matrix && !grey) rgb = applyMat3(color.matrix, ...rgb)
        out[x * 3] = linearToSrgb(rgb[0])
        out[x * 3 + 1] = linearToSrgb(rgb[1])
        out[x * 3 + 2] = linearToSrgb(rgb[2])
      }
    }
  }
}

/**
 * Rows of a reader as RGBA half floats.
 * @param reader - The reader.
 * @param y0 - First row.
 * @param rows - Row count.
 * @param out - Destination, at least `width * rows * 4` halves.
 */
export function readHalfRows(reader: RasterReader, y0: number, rows: number, out: Uint16Array): void {
  const toHalf = createHalfEncoder()
  const row = new Float32Array(reader.width * 3)
  const alpha = new Float32Array(reader.width)
  for (let y = 0; y < rows; y++) {
    reader.row(y0 + y, row, alpha)
    for (let x = 0, o = y * reader.width * 4; x < reader.width; x++, o += 4) {
      const k = alpha[x] // transparency is composited over black, as every view of the photo shows it
      out[o] = toHalf(row[x * 3] * k)
      out[o + 1] = toHalf(row[x * 3 + 1] * k)
      out[o + 2] = toHalf(row[x * 3 + 2] * k)
      out[o + 3] = HALF_ONE
    }
  }
}

/**
 * The display image of a raster, area-averaged down to `maxDim`.
 * @param raster - The decoder's pixels.
 * @param maxDim - Longest side of the result (omit for full size).
 * @returns The image, opaque: transparent pixels are composited over black.
 */
export function rasterToDisplay(raster: Raster, maxDim?: number): DisplayImage {
  const reader = rasterReader(raster)
  const { width, height } = reader
  const scale = maxDim ? Math.min(1, maxDim / Math.max(width, height)) : 1
  const ow = Math.max(1, Math.round(width * scale))
  const oh = Math.max(1, Math.round(height * scale))
  const data = new Uint16Array(ow * oh * 4)
  if (ow === width && oh === height) {
    readHalfRows(reader, 0, height, data)
    return { kind: "display", width, height, data }
  }
  const row = new Float32Array(width * 3)
  const alpha = new Float32Array(width)
  let loaded = -1
  /**
   * The position of a source pixel in its row; rows are asked for in order, so one row is kept.
   * @param p - Pixel index.
   * @returns The column.
   */
  const column = (p: number): number => {
    const x = p % width
    const y = (p - x) / width
    if (y !== loaded) reader.row((loaded = y), row, alpha)
    return x
  }
  /**
   * Area-averages one set of channels.
   * @param at - A channel of a source pixel.
   * @returns The sums per output pixel (3 channels).
   */
  const average = (at: (p: number, ch: number) => number): Float32Array => {
    const acc = new Float32Array(ow * oh * 3)
    const steps = areaAverageRows(at, width, height, ow, oh, acc)
    while (!steps.next().done) {
      // Run it straight through: each row's sums land in `acc`.
    }
    return acc
  }
  const colour = average((p, ch) => {
    const x = column(p)
    return row[x * 3 + ch] * alpha[x]
  })
  // ponytail: a second pass over the source for alpha; fold it into the first if large transparent files get slow.
  const opacity = raster.alpha ? average(p => alpha[column(p)]) : null
  const norm = 1 / ((width / ow) * (height / oh))
  const toHalf = createHalfEncoder()
  for (let p = 0; p < ow * oh; p++) {
    for (let ch = 0; ch < 3; ch++) data[p * 4 + ch] = toHalf(colour[p * 3 + ch] * norm)
    data[p * 4 + 3] = opacity ? toHalf(opacity[p * 3] * norm) : HALF_ONE
  }
  return { kind: "display", width: ow, height: oh, data }
}
