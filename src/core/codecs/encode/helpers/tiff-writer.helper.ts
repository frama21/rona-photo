import type { EncodeMeta } from "@/core/codecs/encode/types/streaming-encoder.types"
import type { TiffEntry } from "@/core/codecs/encode/types/tiff-writer.types"
import { TIFF_TYPE_SIZE as TYPE_SIZE } from "@/core/codecs/encode/constants/tiff-writer.constant"

/**
 * Header and IFD of an uncompressed, little-endian, chunky RGB baseline TIFF whose pixel strips follow directly.
 * Every size is known before the first row, so strip offsets and byte counts are written up front and the pixels
 * can be streamed afterwards (RowsPerStrip = one band).
 * @param meta - Size, bit depth, resolution, text tags and ICC profile.
 * @param rowsPerStrip - Rows per strip (the band height).
 * @returns The bytes that precede the first strip.
 */
export function buildTiffHeader(meta: EncodeMeta, rowsPerStrip: number): Uint8Array {
  const { width, height, bitDepth } = meta
  const rowBytes = width * 3 * (bitDepth / 8)
  const strips = Math.ceil(height / rowsPerStrip)
  const counts = Array.from(
    { length: strips },
    (_, i) => Math.min(rowsPerStrip, height - i * rowsPerStrip) * rowBytes
  )
  /**
   * A NUL-terminated ASCII value.
   * @param s - The text.
   * @returns Its bytes.
   */
  const ascii = (s: string): Uint8Array => new TextEncoder().encode(`${s}\0`)
  const ppi = Math.max(1, Math.round(meta.ppi || 72))
  const entries: TiffEntry[] = [
    { tag: 256, type: 4, values: [width] }, // ImageWidth
    { tag: 257, type: 4, values: [height] }, // ImageLength
    { tag: 258, type: 3, values: [bitDepth, bitDepth, bitDepth] }, // BitsPerSample
    { tag: 259, type: 3, values: [1] }, // Compression = none
    { tag: 262, type: 3, values: [2] }, // PhotometricInterpretation = RGB
    { tag: 273, type: 4, values: new Array(strips).fill(0) }, // StripOffsets (filled below)
    { tag: 277, type: 3, values: [3] }, // SamplesPerPixel
    { tag: 278, type: 4, values: [rowsPerStrip] }, // RowsPerStrip
    { tag: 279, type: 4, values: counts }, // StripByteCounts
    { tag: 282, type: 5, values: [ppi, 1] }, // XResolution
    { tag: 283, type: 5, values: [ppi, 1] }, // YResolution
    { tag: 284, type: 3, values: [1] }, // PlanarConfiguration = chunky
    { tag: 296, type: 3, values: [2] }, // ResolutionUnit = inch
    { tag: 305, type: 2, values: ascii("LUMEN") } // Software
  ]
  for (const [tag, text] of Object.entries(meta.tiffText ?? {}))
    if (text) entries.push({ tag: Number(tag), type: 2, values: ascii(text) })
  if (meta.icc) entries.push({ tag: 34675, type: 7, values: meta.icc }) // ICC profile
  entries.sort((a, b) => a.tag - b.tag)

  /**
   * TIFF value count of an entry.
   * @param e - The entry.
   * @returns Its count.
   */
  const count = (e: TiffEntry): number => (e.type === 5 ? e.values.length / 2 : e.values.length)
  /**
   * Byte size of an entry's values.
   * @param e - The entry.
   * @returns The size.
   */
  const bytesOf = (e: TiffEntry): number => count(e) * TYPE_SIZE[e.type]
  const ifdSize = 2 + entries.length * 12 + 4
  let extra = 8 + ifdSize
  const extraAt = new Map<TiffEntry, number>()
  for (const e of entries)
    if (bytesOf(e) > 4) {
      extraAt.set(e, extra)
      extra += bytesOf(e) + (bytesOf(e) % 2) // word-aligned
    }
  const dataStart = extra
  const offsets = entries.find(e => e.tag === 273)!.values as number[]
  for (let i = 0, at = dataStart; i < strips; at += counts[i++]) offsets[i] = at

  const out = new Uint8Array(dataStart)
  const dv = new DataView(out.buffer)
  out.set([0x49, 0x49, 42, 0]) // "II", 42
  dv.setUint32(4, 8, true)
  dv.setUint16(8, entries.length, true)
  /**
   * Writes an entry's values at a byte position.
   * @param e - The entry.
   * @param at - Where.
   */
  const writeValues = (e: TiffEntry, at: number): void => {
    if (e.type === 2 || e.type === 7) out.set(e.values as Uint8Array, at)
    else
      (e.values as number[]).forEach((v, i) => {
        if (e.type === 3) dv.setUint16(at + i * 2, v, true)
        else dv.setUint32(at + i * 4, v, true)
      })
  }
  entries.forEach((e, i) => {
    const p = 10 + i * 12
    dv.setUint16(p, e.tag, true)
    dv.setUint16(p + 2, e.type, true)
    dv.setUint32(p + 4, count(e), true)
    const at = extraAt.get(e)
    if (at === undefined) writeValues(e, p + 8)
    else {
      dv.setUint32(p + 8, at, true)
      writeValues(e, at)
    }
  })
  dv.setUint32(10 + entries.length * 12, 0, true) // no next IFD
  return out
}

/**
 * Packs RGBA rows into the TIFF's RGB samples (little-endian for 16-bit), dropping alpha.
 * @param rows - RGBA samples.
 * @param pixels - Pixel count.
 * @param bitDepth - 8 or 16.
 * @returns The strip bytes.
 */
export function packRgb(rows: Uint8Array | Uint16Array, pixels: number, bitDepth: 8 | 16): Uint8Array {
  if (bitDepth === 8) {
    const out = new Uint8Array(pixels * 3)
    for (let p = 0; p < pixels; p++) {
      out[p * 3] = rows[p * 4]
      out[p * 3 + 1] = rows[p * 4 + 1]
      out[p * 3 + 2] = rows[p * 4 + 2]
    }
    return out
  }
  const out = new Uint16Array(pixels * 3) // platform order is little-endian on every browser engine
  for (let p = 0; p < pixels; p++) {
    out[p * 3] = rows[p * 4]
    out[p * 3 + 1] = rows[p * 4 + 1]
    out[p * 3 + 2] = rows[p * 4 + 2]
  }
  return new Uint8Array(out.buffer)
}
