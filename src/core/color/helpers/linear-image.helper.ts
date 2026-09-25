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
import { buildHalfToFloatTable, createHalfEncoder, linearToSrgb } from "@/core/color/helpers/raw-transfer.helper"
import { readMat3 } from "@/core/color/helpers/raw-color.helper"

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
 * Writes one display pixel: soft gamut mapping (as `compressGamut`, allocation-free for hot loops), clamp, sRGB
 * encode through a 4097-entry table.
 * @param out - RGBA8 output.
 * @param o - Offset of the pixel in `out`.
 * @param r - Linear red.
 * @param g - Linear green.
 * @param b - Linear blue.
 * @param encode - Linear 0-1 (in 1/4096 steps) → sRGB byte.
 */
function writeDisplayPixel(
  out: Uint8ClampedArray,
  o: number,
  r: number,
  g: number,
  b: number,
  encode: Uint8Array
): void {
  const mn = Math.min(r, g, b)
  if (mn < 0) {
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const t = l > 0 ? l / (l - mn) : 0
    r = l + (r - l) * t
    g = l + (g - l) * t
    b = l + (b - l) * t
  }
  out[o] = encode[Math.round((r <= 0 ? 0 : r >= 1 ? 1 : r) * 4096)]
  out[o + 1] = encode[Math.round((g <= 0 ? 0 : g >= 1 ? 1 : g) * 4096)]
  out[o + 2] = encode[Math.round((b <= 0 ? 0 : b >= 1 ? 1 : b) * 4096)]
  out[o + 3] = 255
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
  if (!linearSizeOk(width, height) || (colors !== 3 && colors !== 1) || src.length < width * height * colors)
    throw new Error("RAW decode produced an unusable image")
  const scale = maxDim ? Math.min(1, maxDim / Math.max(width, height)) : 1
  const ow = Math.max(1, Math.round(width * scale))
  const oh = Math.max(1, Math.round(height * scale))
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
  const row = new Float32Array(ow * 3)
  for (let y = 0; y < height; y++) {
    row.fill(0)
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
    for (let oy = Math.floor(y / sy); oy < oh && oy * sy < y + 1; oy++) {
      const w = Math.min(y + 1, (oy + 1) * sy) - Math.max(y, oy * sy)
      if (w <= 0) continue
      const base = oy * ow * 3
      for (let i = 0; i < ow * 3; i++) acc[base + i] += row[i] * w
    }
  }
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
 * The as-shot, display-referred sRGB rendering of a linear image (baseline exposure, soft gamut mapping, one
 * sRGB encode). This is what 8-bit consumers (AI masks, Auto, thumbnails, the CPU fallback) start from.
 * @param img - The linear image.
 * @returns RGBA8 pixels.
 */
export function linearToDisplayRgba(img: LinearImage): Uint8ClampedArray<ArrayBuffer> {
  const { width, height, data, color } = img
  const out = new Uint8ClampedArray(width * height * 4)
  const gain = 2 ** color.baselineExposure
  const half = buildHalfToFloatTable()
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = color.camToSrgb
  const encode = new Uint8Array(4097)
  for (let i = 0; i <= 4096; i++) encode[i] = Math.round(linearToSrgb(i / 4096) * 255)
  for (let p = 0; p < width * height; p++) {
    const cr = half[data[p * 4]] * gain
    const cg = half[data[p * 4 + 1]] * gain
    const cb = half[data[p * 4 + 2]] * gain
    writeDisplayPixel(
      out,
      p * 4,
      m0 * cr + m1 * cg + m2 * cb,
      m3 * cr + m4 * cg + m5 * cb,
      m6 * cr + m7 * cg + m8 * cb,
      encode
    )
  }
  return out
}

/**
 * The as-shot display rendering straight from LibRaw's 16-bit camera RGB, without building a linear image (import
 * only needs thumbnails). Same math as {@link linearToDisplayRgba}.
 * @param src - LibRaw's packed pixels (`colors` per pixel).
 * @param width - Width.
 * @param height - Height.
 * @param colors - Channels per source pixel (3, or 1 for monochrome).
 * @param lut - 16-bit code → linear value.
 * @param color - The camera colour.
 * @returns RGBA8 pixels.
 */
export function rawToDisplayRgba(
  src: Uint16Array,
  width: number,
  height: number,
  colors: number,
  lut: Float32Array,
  color: RawColor
): Uint8ClampedArray<ArrayBuffer> {
  if (!linearSizeOk(width, height) || (colors !== 3 && colors !== 1) || src.length < width * height * colors)
    throw new Error("RAW decode produced an unusable image")
  const out = new Uint8ClampedArray(width * height * 4)
  const gain = 2 ** color.baselineExposure
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = color.camToSrgb
  const encode = new Uint8Array(4097)
  for (let i = 0; i <= 4096; i++) encode[i] = Math.round(linearToSrgb(i / 4096) * 255)
  const g1 = colors === 3 ? 1 : 0
  const g2 = colors === 3 ? 2 : 0
  for (let p = 0; p < width * height; p++) {
    const s = p * colors
    const cr = lut[src[s]] * gain
    const cg = lut[src[s + g1]] * gain
    const cb = lut[src[s + g2]] * gain
    writeDisplayPixel(
      out,
      p * 4,
      m0 * cr + m1 * cg + m2 * cb,
      m3 * cr + m4 * cg + m5 * cb,
      m6 * cr + m7 * cg + m8 * cb,
      encode
    )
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
