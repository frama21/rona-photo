/**
 * Minimal ICC v2 matrix/TRC display profiles for Adobe RGB (1998) and Display
 * P3, generated in-code (no library, no bundled binary). A wide-gamut export
 * carries one of these so an ICC-aware viewer interprets the converted pixels
 * correctly (see color-convert.ts for the pixel math).
 *
 * The colorant XYZ values are the standard D50-adapted primaries (each column
 * sums to the D50 white point, 0.9642/1.0/0.8249 — the ICC PCS illuminant), so
 * no chromatic-adaptation ('chad') tag is required. Encoding is described by the
 * TRC: a gamma curve for Adobe RGB, a sampled sRGB curve for Display P3.
 */
import { srgbToLinear } from "@/core/color/helpers/conversions.helper"

type Space = "adobe-rgb" | "display-p3"

/** D50-adapted primary colorant XYZ (columns sum to D50 white). */
const PRIMARIES: Record<
  Space,
  { r: [number, number, number]; g: [number, number, number]; b: [number, number, number] }
> = {
  "adobe-rgb": {
    r: [0.60974, 0.31111, 0.01947],
    g: [0.20528, 0.62567, 0.06087],
    b: [0.14919, 0.06322, 0.74457]
  },
  "display-p3": {
    r: [0.51512, 0.24119, -0.00105],
    g: [0.29198, 0.69225, 0.04189],
    b: [0.1571, 0.06657, 0.78407]
  }
}

const D50: [number, number, number] = [0.9642, 1.0, 0.8249]
const ADOBE_GAMMA = 2.19921875

/** Little byte-list writer for big-endian ICC fields. */
class Writer {
  readonly bytes: number[] = []
  /**
   * Appends one byte.
   * @param v - The byte value.
   */
  u8(v: number): void {
    this.bytes.push(v & 0xff)
  }
  /**
   * Appends a big-endian 16-bit value.
   * @param v - The value.
   */
  u16(v: number): void {
    this.u8(v >>> 8)
    this.u8(v)
  }
  /**
   * Appends a big-endian 32-bit value.
   * @param v - The value.
   */
  u32(v: number): void {
    this.u8(v >>> 24)
    this.u8(v >>> 16)
    this.u8(v >>> 8)
    this.u8(v)
  }
  /**
   * s15Fixed16Number.
   * @param v - The value.
   */
  s15f16(v: number): void {
    this.u32(Math.round(v * 65536) >>> 0)
  }
  /**
   * Appends ASCII characters.
   * @param s - The text.
   */
  ascii(s: string): void {
    for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i))
  }
}

/**
 * An XYZType tag.
 * @param x - X.
 * @param y - Y.
 * @param z - Z.
 * @returns The tag bytes.
 */
function xyzTag(x: number, y: number, z: number): number[] {
  const w = new Writer()
  w.ascii("XYZ ")
  w.u32(0)
  w.s15f16(x)
  w.s15f16(y)
  w.s15f16(z)
  return w.bytes
}

/**
 * curveType with a single u8Fixed8 gamma value.
 * @param gamma - The gamma value.
 * @returns The tag bytes.
 */
function gammaCurve(gamma: number): number[] {
  const w = new Writer()
  w.ascii("curv")
  w.u32(0)
  w.u32(1)
  w.u16(Math.round(gamma * 256))
  return w.bytes
}

/**
 * curveType sampled from a transfer function (device value → linear).
 * @param fn - The transfer function.
 * @param n - Number of samples.
 * @returns The tag bytes.
 */
function sampledCurve(fn: (x: number) => number, n: number): number[] {
  const w = new Writer()
  w.ascii("curv")
  w.u32(0)
  w.u32(n)
  for (let i = 0; i < n; i++) {
    const v = fn(i / (n - 1))
    w.u16(Math.max(0, Math.min(65535, Math.round(v * 65535))))
  }
  return w.bytes
}

/**
 * textDescriptionType (ICC v2): ASCII invariant + empty Unicode/ScriptCode.
 * @param name - The profile description.
 * @returns The tag bytes.
 */
function descTag(name: string): number[] {
  const w = new Writer()
  w.ascii("desc")
  w.u32(0)
  w.u32(name.length + 1)
  w.ascii(name)
  w.u8(0) // ASCII null terminator
  w.u32(0) // Unicode language code
  w.u32(0) // Unicode count
  w.u16(0) // ScriptCode code
  w.u8(0) // ScriptCode count
  for (let i = 0; i < 67; i++) w.u8(0) // Macintosh ScriptCode buffer
  return w.bytes
}

/**
 * A textType tag (e.g. the copyright).
 * @param text - The text.
 * @returns The tag bytes.
 */
function textTag(text: string): number[] {
  const w = new Writer()
  w.ascii("text")
  w.u32(0)
  w.ascii(text)
  w.u8(0)
  return w.bytes
}

/**
 * Rounds up to a multiple of 4 (ICC tag alignment).
 * @param n - The byte count.
 * @returns The padded count.
 */
function pad4(n: number): number {
  return (n + 3) & ~3
}

/**
 * Builds an ICC v2 matrix/TRC profile for Adobe RGB or Display P3.
 * @param space - The colour space.
 * @returns The profile's bytes.
 */
function buildProfile(space: Space): Uint8Array {
  const prim = PRIMARIES[space]
  const trc = space === "display-p3" ? sampledCurve(srgbToLinear, 1024) : gammaCurve(ADOBE_GAMMA)
  const name = space === "display-p3" ? "Display P3 (LUMEN)" : "Adobe RGB (1998) (LUMEN)"

  // rTRC/gTRC/bTRC share one identical data block (allowed: tags may co-point).
  const trcKey = "__trc__"
  const blocks: Array<{ key: string; data: number[] }> = [
    { key: "desc", data: descTag(name) },
    { key: "wtpt", data: xyzTag(...D50) },
    { key: "rXYZ", data: xyzTag(...prim.r) },
    { key: "gXYZ", data: xyzTag(...prim.g) },
    { key: "bXYZ", data: xyzTag(...prim.b) },
    { key: trcKey, data: trc },
    { key: "cprt", data: textTag("Public Domain (CC0) - generated by LUMEN") }
  ]

  const tags: Array<[sig: string, key: string]> = [
    ["desc", "desc"],
    ["wtpt", "wtpt"],
    ["rXYZ", "rXYZ"],
    ["gXYZ", "gXYZ"],
    ["bXYZ", "bXYZ"],
    ["rTRC", trcKey],
    ["gTRC", trcKey],
    ["bTRC", trcKey],
    ["cprt", "cprt"]
  ]

  // Lay out unique data blocks after the header + tag table.
  const tagTableSize = 4 + tags.length * 12
  let offset = pad4(128 + tagTableSize)
  const placed = new Map<string, { offset: number; size: number }>()
  for (const { key, data } of blocks) {
    placed.set(key, { offset, size: data.length })
    offset = pad4(offset + data.length)
  }
  const total = offset

  const out = new Uint8Array(total)

  // --- Header (128 bytes) ---
  const h = new Writer()
  h.u32(total) // profile size
  h.u32(0) // preferred CMM
  h.u32(0x02100000) // version 2.1.0
  h.ascii("mntr") // device class
  h.ascii("RGB ") // data color space
  h.ascii("XYZ ") // PCS
  for (let i = 0; i < 12; i++) h.u8(0) // date/time
  h.ascii("acsp") // signature
  for (let i = 0; i < 24; i++) h.u8(0) // platform..attributes
  h.u32(0) // rendering intent = perceptual
  h.s15f16(D50[0]) // PCS illuminant (D50)
  h.s15f16(D50[1])
  h.s15f16(D50[2])
  while (h.bytes.length < 128) h.u8(0) // creator + profile ID + reserved
  out.set(h.bytes.slice(0, 128), 0)

  // --- Tag table ---
  const t = new Writer()
  t.u32(tags.length)
  for (const [sig, key] of tags) {
    const p = placed.get(key)!
    t.ascii(sig)
    t.u32(p.offset)
    t.u32(p.size)
  }
  out.set(t.bytes, 128)

  // --- Tag data ---
  for (const { key, data } of blocks) {
    out.set(data, placed.get(key)!.offset)
  }

  return out
}

const cache = new Map<Space, Uint8Array>()

/**
 * The ICC profile bytes for a wide-gamut export space, or null for sRGB.
 * @param space - The export colour space.
 * @returns The profile, or null for sRGB.
 */
export function iccProfileFor(space: string): Uint8Array | null {
  if (space !== "adobe-rgb" && space !== "display-p3") return null
  let profile = cache.get(space)
  if (!profile) {
    profile = buildProfile(space)
    cache.set(space, profile)
  }
  return profile
}
