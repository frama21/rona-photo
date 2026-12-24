/**
 * CMYK to sRGB: through an embedded profile's A2B table (lut8, lut16 or lutAToB), else the plain conversion.
 * Profiles come from untrusted files: every offset is checked against its tag. Black point compensation is not
 * applied, so the inks' black stays as dark as the press prints it.
 */

import { SRGB_D50_XYZ, SRGB_STEPS } from "@/core/color/constants"
import type { A2B, CmykTransform, Curve } from "@/core/color/types"
import { clamp01 } from "@/core/helpers"
import { iccCurve, iccTags, sig } from "./color-transform.helpers"
import { linearToSrgb } from "./conversions.helpers"
import { invertMat3 } from "./raw-color.helpers"

/**
 * A table lookup over 0..1 with linear interpolation.
 * @param table - The entries.
 * @returns The curve.
 */
function sampled(table: Float32Array): Curve {
  const last = table.length - 1
  return v => {
    const x = clamp01(v) * last
    const i = Math.min(Math.floor(x), last - 1)
    return table[i] + (table[i + 1] - table[i]) * (x - i)
  }
}

/**
 * Unsigned samples as 0..1.
 * @param view - The profile.
 * @param at - First byte.
 * @param count - Sample count.
 * @param bytes - 1 or 2.
 * @returns The samples.
 */
function samples(view: DataView, at: number, count: number, bytes: number): Float32Array {
  return Float32Array.from({ length: count }, (_, i) =>
    bytes === 1 ? view.getUint8(at + i) / 255 : view.getUint16(at + i * 2) / 65535
  )
}

/**
 * A `mft1` or `mft2` tag.
 * @param view - The tag.
 * @param bytes - 1 for lut8, 2 for lut16.
 * @param xyz - Whether the connection space is XYZ.
 * @returns The pipeline, or undefined.
 */
function lutType(view: DataView, bytes: number, xyz: boolean): A2B | undefined {
  const start = bytes === 1 ? 48 : 52
  if (view.byteLength < start || view.getUint8(8) !== 4 || view.getUint8(9) !== 3) return undefined
  const g = view.getUint8(10)
  const n = bytes === 1 ? 256 : view.getUint16(48)
  const m = bytes === 1 ? 256 : view.getUint16(50)
  const nodes = g ** 4 * 3
  if (g < 2 || n < 2 || m < 2 || start + (4 * n + nodes + 3 * m) * bytes > view.byteLength) return undefined
  const input = [0, 1, 2, 3].map(c => sampled(samples(view, start + c * n * bytes, n, bytes)))
  const clutAt = start + 4 * n * bytes
  const output = [0, 1, 2].map(c => sampled(samples(view, clutAt + (nodes + c * m) * bytes, m, bytes)))
  // lut16 keeps the version 2 Lab encoding (L* 100 is 0xFF00) in every profile version.
  const lut16: A2B["lab"] = [6_553_500 / 65280, 65535 / 256, -128]
  return {
    input,
    grid: [g, g, g, g],
    clut: samples(view, clutAt, nodes, bytes),
    output: pcs => {
      for (let c = 0; c < 3; c++) pcs[c] = output[c](pcs[c])
    },
    lab: bytes === 1 || xyz ? [100, 255, -128] : lut16
  }
}

/**
 * The curves of a lutAToB, stored one after another, each padded to four bytes.
 * @param tag - The tag's bytes.
 * @param view - A view of them.
 * @param at - Offset of the first curve; 0 means there are none.
 * @param count - How many.
 * @returns The curves (identities when absent), or undefined.
 */
function curveSet(tag: Uint8Array, view: DataView, at: number, count: number): Curve[] | undefined {
  const curves: Curve[] = []
  for (let i = 0; i < count; i++) {
    if (!at) {
      curves.push(v => v)
      continue
    }
    if (at + 12 > tag.length) return undefined
    const curve = iccCurve(tag, view, { at, size: tag.length - at })
    if (!curve) return undefined
    curves.push(curve)
    const length =
      sig(tag, at) === "curv" ? 12 + view.getUint32(at + 8) * 2 : 12 + [1, 3, 4, 5, 7][view.getUint16(at + 8)] * 4
    at += Math.ceil(length / 4) * 4
  }
  return curves
}

/**
 * A `mAB ` tag: A curves, table, M curves, matrix, B curves.
 * @param tag - The tag's bytes.
 * @param view - A view of them.
 * @returns The pipeline, or undefined.
 */
function lutAToB(tag: Uint8Array, view: DataView): A2B | undefined {
  if (view.byteLength < 32 || view.getUint8(8) !== 4 || view.getUint8(9) !== 3) return undefined
  const [atB, atMatrix, atM, atClut, atA] = [12, 16, 20, 24, 28].map(o => view.getUint32(o))
  if (!atB || !atClut || atClut + 20 > view.byteLength || atMatrix + 48 > view.byteLength) return undefined
  const grid = [0, 1, 2, 3].map(i => view.getUint8(atClut + i))
  const precision = view.getUint8(atClut + 16)
  const nodes = grid[0] * grid[1] * grid[2] * grid[3] * 3
  if (Math.min(...grid) < 2 || (precision !== 1 && precision !== 2)) return undefined
  if (atClut + 20 + nodes * precision > view.byteLength) return undefined
  const input = curveSet(tag, view, atA, 4)
  const middle = curveSet(tag, view, atM, 3)
  const b = curveSet(tag, view, atB, 3)
  if (!input || !middle || !b) return undefined
  const e = atMatrix
    ? Array.from({ length: 12 }, (_, i) => view.getInt32(atMatrix + i * 4) / 65536)
    : [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]
  return {
    input,
    grid,
    clut: samples(view, atClut + 20, nodes, precision),
    output: pcs => {
      const x = middle[0](pcs[0])
      const y = middle[1](pcs[1])
      const z = middle[2](pcs[2])
      for (let c = 0; c < 3; c++)
        pcs[c] = b[c](clamp01(e[c * 3] * x + e[c * 3 + 1] * y + e[c * 3 + 2] * z + e[9 + c]))
    },
    lab: [100, 255, -128]
  }
}

/**
 * Interpolation in the 4-D table as LittleCMS does it: tetrahedral in M, Y and K at the two C planes around the
 * value, then linear between them.
 * @param a2b - The pipeline.
 * @returns A lookup that writes the three table values for four inputs.
 */
function lookup({ grid, clut }: A2B): (x: Float64Array, out: Float64Array) => void {
  const stride = [grid[1] * grid[2] * grid[3] * 3, grid[2] * grid[3] * 3, grid[3] * 3, 3]
  const f = new Float64Array(4)
  return (x, out) => {
    let base = 0
    for (let d = 0; d < 4; d++) {
      const p = clamp01(x[d]) * (grid[d] - 1)
      const i = Math.min(Math.floor(p), grid[d] - 2)
      f[d] = p - i
      base += i * stride[d]
    }
    // The three inner axes by falling fraction: the path through the tetrahedron.
    // No destructuring swaps: this runs once per pixel.
    let a = f[1] >= f[2] ? 1 : 2
    let b = 3 - a
    let c = 3
    if (f[b] < f[c]) {
      c = b
      b = 3
      if (f[a] < f[b]) {
        b = a
        a = 3
      }
    }
    const w1 = 1 - f[a]
    const w2 = f[a] - f[b]
    const w3 = f[b] - f[c]
    const w4 = f[c]
    const v2 = stride[a]
    const v3 = v2 + stride[b]
    const v4 = v3 + stride[c]
    for (let ch = 0; ch < 3; ch++) {
      const p = base + ch
      const q = p + stride[0]
      const low = w1 * clut[p] + w2 * clut[p + v2] + w3 * clut[p + v3] + w4 * clut[p + v4]
      const high = w1 * clut[q] + w2 * clut[q + v2] + w3 * clut[q + v3] + w4 * clut[q + v4]
      out[ch] = low + (high - low) * f[0]
    }
  }
}

/**
 * The inverse of L*a*b*'s companding.
 * @param t - f(X/Xn), f(Y/Yn) or f(Z/Zn).
 * @returns The tristimulus ratio.
 */
const labInverse = (t: number): number => (t > 6 / 29 ? t * t * t : 3 * (6 / 29) ** 2 * (t - 4 / 29))

/**
 * The transform of a CMYK profile's A2B0 (perceptual, what browsers use) or A2B1 table.
 * @param icc - The profile's bytes.
 * @returns The transform, or undefined when the profile has no table understood here.
 */
export function iccCmykTransform(icc: Uint8Array): CmykTransform | undefined {
  if (icc.length < 132 || sig(icc, 36) !== "acsp" || sig(icc, 16) !== "CMYK") return undefined
  const pcsSpace = sig(icc, 20)
  if (pcsSpace !== "Lab " && pcsSpace !== "XYZ ") return undefined
  const tags = iccTags(icc, new DataView(icc.buffer, icc.byteOffset, icc.byteLength))
  const entry = tags.get("A2B0") ?? tags.get("A2B1")
  if (!entry) return undefined
  const tag = icc.subarray(entry.at, entry.at + entry.size)
  const view = new DataView(tag.buffer, tag.byteOffset, tag.byteLength)
  const xyz = pcsSpace === "XYZ "
  const type = sig(tag, 0)
  let a2b: A2B | undefined
  if (type === "mft1") a2b = lutType(view, 1, xyz)
  else if (type === "mft2") a2b = lutType(view, 2, xyz)
  else if (type === "mAB ") a2b = lutAToB(tag, view)
  if (!a2b) return undefined

  const { input, output, lab } = a2b
  const table = lookup(a2b)
  const toSrgb = invertMat3(SRGB_D50_XYZ)!
  // The sRGB curve as a table: its power function three times per pixel is a large share of a 24 MP photo.
  const encode = sampled(Float32Array.from({ length: SRGB_STEPS + 1 }, (_, i) => linearToSrgb(i / SRGB_STEPS)))
  // D50 white as the matrix has it, so that paper white comes out as exactly 1.
  const [xn, , zn] = [0, 3, 6].map(r => SRGB_D50_XYZ[r] + SRGB_D50_XYZ[r + 1] + SRGB_D50_XYZ[r + 2])
  const x = new Float64Array(4)
  const pcs = new Float64Array(3)
  return (ink, out) => {
    for (let c = 0; c < 4; c++) x[c] = input[c](ink[c])
    table(x, pcs)
    output(pcs)
    let X: number
    let Y: number
    let Z: number
    if (xyz) {
      // XYZ is encoded with 0x8000 as 1.0.
      X = (pcs[0] * 65535) / 32768
      Y = (pcs[1] * 65535) / 32768
      Z = (pcs[2] * 65535) / 32768
    } else {
      const fy = (pcs[0] * lab[0] + 16) / 116
      X = xn * labInverse(fy + (pcs[1] * lab[1] + lab[2]) / 500)
      Y = labInverse(fy)
      Z = zn * labInverse(fy - (pcs[2] * lab[1] + lab[2]) / 200)
    }
    for (let c = 0; c < 3; c++) out[c] = encode(toSrgb[c * 3] * X + toSrgb[c * 3 + 1] * Y + toSrgb[c * 3 + 2] * Z)
  }
}

/**
 * Without a profile: each ink multiplied by black, on the stored values (as OpenJPEG's color.c does).
 * @param ink - C, M, Y, K in 0..1.
 * @param out - Receives R, G, B in 0..1.
 */
export const plainCmyk: CmykTransform = (ink, out) => {
  for (let c = 0; c < 3; c++) out[c] = (1 - ink[c]) * (1 - ink[3])
}

/**
 * Converts interleaved CMYK samples to RGB in the same buffer.
 * @param data - Four samples per pixel, 0 = no ink.
 * @param max - The largest sample value.
 * @param transform - The conversion.
 * @returns A view of the buffer's first three quarters, three samples per pixel.
 */
export function cmykToRgbInPlace<T extends Uint8Array | Uint16Array>(
  data: T,
  max: number,
  transform: CmykTransform
): T {
  const ink = new Float64Array(4)
  const out = new Float64Array(3)
  // Print files have long flat runs: the last pixel's result is kept.
  let [c, m, y, k] = [-1, -1, -1, -1]
  for (let i = 0, o = 0; i < data.length; i += 4, o += 3) {
    if (data[i] !== c || data[i + 1] !== m || data[i + 2] !== y || data[i + 3] !== k) {
      c = data[i]
      m = data[i + 1]
      y = data[i + 2]
      k = data[i + 3]
      ink[0] = c / max
      ink[1] = m / max
      ink[2] = y / max
      ink[3] = k / max
      transform(ink, out)
    }
    data[o] = Math.round(out[0] * max)
    data[o + 1] = Math.round(out[1] * max)
    data[o + 2] = Math.round(out[2] * max)
  }
  return data.subarray(0, (data.length / 4) * 3) as T
}
