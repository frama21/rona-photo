/**
 * Building, displaying and caching PV2 linear RAW images (ADR-0022). React-free and worker-safe; sizes and the
 * cache format are checked because both come from outside (a decoder, an OPFS file).
 */

import type { LinearImage, RawColor } from "@/core/color/types/raw-color.types"
import {
  HALF_ONE,
  LINEAR_CACHE_MAGIC,
  MAX_LINEAR_HEADER_BYTES,
  MAX_LINEAR_PIXELS,
  MAX_LINEAR_SIDE
} from "@/core/color/constants/raw-color.constant"
import { createSlicer } from "@/core/helpers/yield.helper"
import { buildHalfToFloatTable, createHalfEncoder } from "@/core/color/helpers/raw-transfer.helper"
import { cameraToWorking, readMat3 } from "@/core/color/helpers/raw-color.helper"
import { cameraProfileFor, createDisplayFinisher } from "@/core/color/profiles/helpers/camera-profile.helper"
import { LUMEN_COLOR } from "@/core/color/profiles/constants/camera-profiles.constant"
import type { PhotoMatch } from "@/shared/entities/edit-settings"

/**
 * Whether a size is acceptable for a linear image.
 * @param width - Width in pixels.
 * @param height - Height in pixels.
 * @returns True when both sides and the pixel count are within the caps.
 */
export function linearSizeOk(width: number, height: number): boolean {
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width > 0 &&
    height > 0 &&
    width <= MAX_LINEAR_SIDE &&
    height <= MAX_LINEAR_SIDE &&
    width * height <= MAX_LINEAR_PIXELS
  )
}

/**
 * Box-averages source row `y` horizontally into `row` (ow × 3 floats, overwritten).
 * @param at - Linear value of a channel of a source pixel.
 * @param y - Source row.
 * @param width - Source width.
 * @param sx - Source pixels per output column.
 * @param row - Destination row accumulator.
 */
function averageSourceRow(
  at: (p: number, ch: number) => number,
  y: number,
  width: number,
  sx: number,
  row: Float32Array
): void {
  row.fill(0)
  const ow = row.length / 3
  for (let ox = 0; ox < ow; ox++) {
    const x0 = ox * sx
    const x1 = x0 + sx
    for (let x = Math.floor(x0); x < Math.min(Math.ceil(x1), width); x++) {
      const w = Math.min(x + 1, x1) - Math.max(x, x0)
      const p = y * width + x
      row[ox * 3] += at(p, 0) * w
      row[ox * 3 + 1] += at(p, 1) * w
      row[ox * 3 + 2] += at(p, 2) * w
    }
  }
}

/**
 * Streams the source one row at a time into per-output-pixel area sums (separable area average, un-normalised),
 * pausing after every source row so a caller can either run it straight through or hand the main thread back in
 * between.
 * @param at - Linear value of channel `ch` of source pixel `p`.
 * @param width - Source width.
 * @param height - Source height.
 * @param ow - Output width.
 * @param oh - Output height.
 * @param acc - Receives the RGB sums per output pixel (`ow * oh * 3`); multiply by `1 / (sx * sy)` to normalise.
 */
function* areaAverageRows(
  at: (p: number, ch: number) => number,
  width: number,
  height: number,
  ow: number,
  oh: number,
  acc: Float32Array
): Generator<void> {
  const sx = width / ow
  const sy = height / oh
  const row = new Float32Array(ow * 3)
  for (let y = 0; y < height; y++) {
    averageSourceRow(at, y, width, sx, row)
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
 * Checks a decoder's output and works out the output size for `maxDim`.
 * @param src - LibRaw's packed pixels.
 * @param width - Source width.
 * @param height - Source height.
 * @param colors - Channels per source pixel.
 * @param maxDim - Longest output side (omit for full size).
 * @returns The output width and height.
 */
function linearOutputSize(
  src: Uint16Array,
  width: number,
  height: number,
  colors: number,
  maxDim?: number
): { ow: number; oh: number } {
  if (!linearSizeOk(width, height) || (colors !== 3 && colors !== 1) || src.length < width * height * colors)
    throw new Error("RAW decode produced an unusable image")
  const scale = maxDim ? Math.min(1, maxDim / Math.max(width, height)) : 1
  return { ow: Math.max(1, Math.round(width * scale)), oh: Math.max(1, Math.round(height * scale)) }
}

/**
 * Turns LibRaw's 16-bit, curve-encoded camera RGB into a linear half-float image, area-averaging down (in linear
 * light, so the average is physically right) to fit `maxDim` when given.
 * @param src - LibRaw's packed pixels (`colors` per pixel).
 * @param width - Source width.
 * @param height - Source height.
 * @param colors - Channels per source pixel (3, or 1 for monochrome).
 * @param lut - 16-bit code → linear value (see `buildLibRawLinearLut`).
 * @param color - The camera colour carried along.
 * @param maxDim - Longest output side (omit for full size).
 * @returns The linear image.
 */
export function buildLinearImage(
  src: Uint16Array,
  width: number,
  height: number,
  colors: number,
  lut: Float32Array,
  color: RawColor,
  maxDim?: number
): LinearImage {
  const { ow, oh } = linearOutputSize(src, width, height, colors, maxDim)
  const data = new Uint16Array(ow * oh * 4)
  const toHalf = createHalfEncoder()
  /**
   * Linear value of channel `ch` of source pixel `p`.
   * @param p - Pixel index.
   * @param ch - Channel.
   * @returns The linear value.
   */
  const at = (p: number, ch: number): number => lut[src[p * colors + (colors === 3 ? ch : 0)]]

  if (ow === width && oh === height) {
    for (let p = 0; p < width * height; p++) {
      for (let ch = 0; ch < 3; ch++) data[p * 4 + ch] = toHalf(at(p, ch))
      data[p * 4 + 3] = HALF_ONE
    }
    return { kind: "linear", width: ow, height: oh, data, color }
  }

  // Separable area average, streamed one source row at a time so only the output is held in float.
  const sx = width / ow
  const sy = height / oh
  const acc = new Float32Array(ow * oh * 3)
  for (const _ of areaAverageRows(at, width, height, ow, oh, acc)) void _
  const norm = 1 / (sx * sy)
  for (let p = 0; p < ow * oh; p++) {
    data[p * 4] = toHalf(acc[p * 3] * norm)
    data[p * 4 + 1] = toHalf(acc[p * 3 + 1] * norm)
    data[p * 4 + 2] = toHalf(acc[p * 3 + 2] * norm)
    data[p * 4 + 3] = HALF_ONE
  }
  return { kind: "linear", width: ow, height: oh, data, color }
}

/**
 * {@link buildLinearImage} that hands the main thread back every few milliseconds, for the paths that run beside
 * the UI (background warm-up, Develop open) instead of freezing it for the whole conversion. The pixels are
 * identical to the synchronous version's.
 * @param src - LibRaw's packed pixels (`colors` per pixel).
 * @param width - Source width.
 * @param height - Source height.
 * @param colors - Channels per source pixel (3, or 1 for monochrome).
 * @param lut - 16-bit code → linear value (see `buildLibRawLinearLut`).
 * @param color - The camera colour carried along.
 * @param maxDim - Longest output side (omit for full size).
 * @returns The linear image.
 */
export async function buildLinearImageAsync(
  src: Uint16Array,
  width: number,
  height: number,
  colors: number,
  lut: Float32Array,
  color: RawColor,
  maxDim?: number
): Promise<LinearImage> {
  const { ow, oh } = linearOutputSize(src, width, height, colors, maxDim)
  if (ow === width && oh === height) return buildLinearImage(src, width, height, colors, lut, color, maxDim)
  const data = new Uint16Array(ow * oh * 4)
  const toHalf = createHalfEncoder()
  /**
   * Linear value of channel `ch` of source pixel `p`.
   * @param p - Pixel index.
   * @param ch - Channel.
   * @returns The linear value.
   */
  const at = (p: number, ch: number): number => lut[src[p * colors + (colors === 3 ? ch : 0)]]
  const tick = createSlicer()
  const acc = new Float32Array(ow * oh * 3)
  for (const _ of areaAverageRows(at, width, height, ow, oh, acc)) {
    void _
    await tick()
  }
  const norm = 1 / ((width / ow) * (height / oh))
  for (let p = 0; p < ow * oh; p++) {
    data[p * 4] = toHalf(acc[p * 3] * norm)
    data[p * 4 + 1] = toHalf(acc[p * 3 + 1] * norm)
    data[p * 4 + 2] = toHalf(acc[p * 3 + 2] * norm)
    data[p * 4 + 3] = HALF_ONE
    if ((p & 0x3fff) === 0) await tick()
  }
  return { kind: "linear", width: ow, height: oh, data, color }
}

/**
 * The as-shot, display-referred sRGB rendering of a linear image (baseline exposure, default camera profile, one
 * sRGB encode). This is what 8-bit consumers (AI masks, Auto, thumbnails, the CPU fallback) start from.
 * @param img - The linear image.
 * @param match - The photo's own refinement of the default profile (ADR-0032), when it has one.
 * @returns RGBA8 pixels.
 */
export function linearToDisplayRgba(img: LinearImage, match?: PhotoMatch): Uint8ClampedArray<ArrayBuffer> {
  const { width, height, data, color } = img
  const out = new Uint8ClampedArray(width * height * 4)
  const gain = 2 ** color.baselineExposure
  const half = buildHalfToFloatTable()
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = cameraToWorking(color)
  const finish = createDisplayFinisher(cameraProfileFor(LUMEN_COLOR.id, match))
  for (let p = 0; p < width * height; p++) {
    const cr = half[data[p * 4]] * gain
    const cg = half[data[p * 4 + 1]] * gain
    const cb = half[data[p * 4 + 2]] * gain
    finish(out, p * 4, m0 * cr + m1 * cg + m2 * cb, m3 * cr + m4 * cg + m5 * cb, m6 * cr + m7 * cg + m8 * cb)
  }
  return out
}

/**
 * {@link linearToDisplayRgba} that hands the main thread back every few milliseconds, so opening a photo does not
 * freeze the UI for the whole conversion. The pixels are identical to the synchronous version's.
 * @param img - The linear image.
 * @param match - The photo's own refinement of the default profile (ADR-0032), when it has one.
 * @returns RGBA8 pixels.
 */
export async function linearToDisplayRgbaAsync(
  img: LinearImage,
  match?: PhotoMatch
): Promise<Uint8ClampedArray<ArrayBuffer>> {
  const { width, height, data, color } = img
  const out = new Uint8ClampedArray(width * height * 4)
  const gain = 2 ** color.baselineExposure
  const half = buildHalfToFloatTable()
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = cameraToWorking(color)
  const finish = createDisplayFinisher(cameraProfileFor(LUMEN_COLOR.id, match))
  const tick = createSlicer()
  for (let p = 0; p < width * height; p++) {
    const cr = half[data[p * 4]] * gain
    const cg = half[data[p * 4 + 1]] * gain
    const cb = half[data[p * 4 + 2]] * gain
    finish(out, p * 4, m0 * cr + m1 * cg + m2 * cb, m3 * cr + m4 * cg + m5 * cb, m6 * cr + m7 * cg + m8 * cb)
    if ((p & 0x3fff) === 0) await tick()
  }
  return out
}

/**
 * Serialises a linear image for the OPFS preview cache: magic, header length, JSON header, then the half floats.
 * @param img - The linear image.
 * @returns The cache blob.
 */
export function encodeLinearCache(img: LinearImage): Blob {
  const header = new TextEncoder().encode(
    JSON.stringify({ width: img.width, height: img.height, color: img.color })
  )
  const len = new Uint32Array([header.length])
  // Pad so the pixel data starts 2-byte aligned (a Uint16Array view needs it).
  const pad = new Uint8Array((LINEAR_CACHE_MAGIC.length + 4 + header.length) % 2)
  return new Blob([LINEAR_CACHE_MAGIC, len, header, pad, img.data as Uint16Array<ArrayBuffer>])
}

/**
 * Reads a cached linear image back. The file is treated as untrusted: wrong magic, oversized header, bad sizes,
 * a short body or a broken colour block all return null.
 * @param buffer - The cache file's bytes.
 * @returns The linear image, or null.
 */
export function decodeLinearCache(buffer: ArrayBuffer): LinearImage | null {
  try {
    const bytes = new Uint8Array(buffer)
    const magic = LINEAR_CACHE_MAGIC.length
    if (bytes.length < magic + 4 || new TextDecoder().decode(bytes.subarray(0, magic)) !== LINEAR_CACHE_MAGIC)
      return null
    const headerLen = new DataView(buffer, magic, 4).getUint32(0, true)
    if (headerLen > MAX_LINEAR_HEADER_BYTES || magic + 4 + headerLen > bytes.length) return null
    const header: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(magic + 4, magic + 4 + headerLen)))
    if (!header || typeof header !== "object") return null
    const { width, height, color } = header as { width: unknown; height: unknown; color: unknown }
    if (typeof width !== "number" || typeof height !== "number" || !linearSizeOk(width, height)) return null
    const c = color as Partial<Record<keyof RawColor, unknown>> | null
    const m =
      c && Array.isArray(c.camToSrgb)
        ? readMat3([0, 3, 6].map(i => (c.camToSrgb as unknown[]).slice(i, i + 3)))
        : null
    /**
     * Whether a header value is a finite number in range.
     * @param v - The value.
     * @param lo - Lower bound.
     * @param hi - Upper bound.
     * @returns True when valid.
     */
    const num = (v: unknown, lo: number, hi: number): v is number =>
      typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi
    if (
      !m ||
      !num(c!.asShotKelvin, 1000, 50000) ||
      !num(c!.asShotTint, -150, 150) ||
      !num(c!.baselineExposure, -8, 8)
    )
      return null
    const start = magic + 4 + headerLen + ((magic + 4 + headerLen) % 2)
    const count = width * height * 4
    if (bytes.length - start < count * 2) return null
    const data = new Uint16Array(buffer.slice(start, start + count * 2))
    return {
      kind: "linear",
      width,
      height,
      data,
      color: {
        camToSrgb: m,
        asShotKelvin: c!.asShotKelvin,
        asShotTint: c!.asShotTint,
        baselineExposure: c!.baselineExposure
      }
    }
  } catch {
    return null
  }
}

/**
 * Converts rows of LibRaw's packed 16-bit pixels to half-float RGBA (alpha 1) — the same values
 * {@link buildLinearImage} produces at full size, one strip at a time, so a 48 MP RAW never exists as a whole
 * linear image.
 * @param src - LibRaw's packed pixels (`colors` per pixel).
 * @param width - Image width.
 * @param colors - Channels per source pixel (3, or 1 for monochrome).
 * @param lut - 16-bit code → linear value.
 * @param y0 - First row.
 * @param rows - Row count.
 * @param out - Destination, at least `width × rows × 4` halves.
 * @param toHalf - Half-float encoder (reused across strips).
 */
export function linearRowsToHalf( // NOSONAR: per-strip hot path; positional args avoid an allocation per strip
  src: Uint16Array,
  width: number,
  colors: number,
  lut: Float32Array,
  y0: number,
  rows: number,
  out: Uint16Array,
  toHalf: (v: number) => number
): void {
  const base = y0 * width
  for (let p = 0; p < width * rows; p++) {
    const s = (base + p) * colors
    for (let ch = 0; ch < 3; ch++) out[p * 4 + ch] = toHalf(lut[src[s + (colors === 3 ? ch : 0)]])
    out[p * 4 + 3] = HALF_ONE
  }
}
