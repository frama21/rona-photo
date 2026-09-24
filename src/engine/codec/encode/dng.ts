/**
 * Best-effort DNG encoder (Enhancement feature, FR-AI-004/005).
 *
 * A real Adobe DNG needs a full raw tag stack — color matrices, CFA layout,
 * per-channel calibration — that cannot be synthesised from an already
 * demosaiced RGB buffer. So this writes the pragmatic file the product settled
 * on: a valid, openable 16-bit RGB TIFF that ALSO carries DNG identity tags
 * (DNGVersion / DNGBackwardVersion / UniqueCameraModel) and is given a `.dng`
 * extension by the caller. It opens as an ordinary 16-bit image in most
 * viewers and announces itself as DNG 1.4; it is deliberately NOT a
 * camera-accurate raw and may not round-trip through raw-only pipelines.
 *
 * Input is top-down RGBA8 (canvas `getImageData` order). Each 8-bit sample is
 * promoted to 16-bit as `v << 8 | v` — filling the container without inventing
 * precision the AI op never produced. Big-endian ('MM'), uncompressed RGB.
 */

const TYPE = { BYTE: 1, ASCII: 2, SHORT: 3, LONG: 4, RATIONAL: 5 } as const

interface Entry {
  tag: number
  type: number
  count: number
  /** 4-byte, already big-endian value/offset field; filled for inline entries. */
  inline?: [number, number, number, number]
  /** Big-endian payload placed in the external region; offset patched into `inline`. */
  external?: Uint8Array
}

/**
 * A SHORT value as a big-endian 4-byte IFD value field.
 * @param v - The value.
 * @returns The 4 bytes.
 */
const short = (v: number): [number, number, number, number] => [(v >> 8) & 0xff, v & 0xff, 0, 0]
/**
 * A LONG value as big-endian bytes.
 * @param v - The value.
 * @returns The 4 bytes.
 */
const long = (v: number): [number, number, number, number] => [
  (v >> 24) & 0xff,
  (v >> 16) & 0xff,
  (v >> 8) & 0xff,
  v & 0xff
]

/**
 * NUL-terminated ASCII bytes.
 * @param text - The text (non-ASCII is truncated to 8 bits).
 * @returns The bytes.
 */
function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length + 1) // NUL-terminated
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff
  return out
}

/**
 * A big-endian TIFF RATIONAL.
 * @param numerator - The numerator.
 * @param denominator - The denominator.
 * @returns The 8 bytes.
 */
function rationalBytes(numerator: number, denominator: number): Uint8Array {
  const buf = new Uint8Array(8)
  const view = new DataView(buf.buffer)
  view.setUint32(0, numerator, false)
  view.setUint32(4, denominator, false)
  return buf
}

/**
 * Encodes an enhanced photo as a best-effort DNG: a 16-bit RGB TIFF with the DNG tags, readable by LUMEN and most editors.
 * @param rgba - RGBA pixels.
 * @param width - Width in pixels.
 * @param height - Height in pixels.
 * @param ppi - Resolution to record.
 * @returns The DNG file's bytes.
 */
export function encodeDngBestEffort(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  ppi: number
): Blob {
  const bitsPerSample = new Uint8Array([0, 16, 0, 16, 0, 16]) // three big-endian uint16
  const stripByteCount = width * height * 6

  // Tag order MUST be ascending (TIFF requirement). StripOffsets is patched
  // once the external region size — and thus the strip position — is known.
  const entries: Entry[] = [
    { tag: 256, type: TYPE.LONG, count: 1, inline: long(width) }, // ImageWidth
    { tag: 257, type: TYPE.LONG, count: 1, inline: long(height) }, // ImageLength
    { tag: 258, type: TYPE.SHORT, count: 3, external: bitsPerSample }, // BitsPerSample
    { tag: 259, type: TYPE.SHORT, count: 1, inline: short(1) }, // Compression = none
    { tag: 262, type: TYPE.SHORT, count: 1, inline: short(2) }, // Photometric = RGB (keeps it openable)
    { tag: 273, type: TYPE.LONG, count: 1, inline: long(0) }, // StripOffsets (patched below)
    { tag: 277, type: TYPE.SHORT, count: 1, inline: short(3) }, // SamplesPerPixel
    { tag: 278, type: TYPE.LONG, count: 1, inline: long(height) }, // RowsPerStrip
    { tag: 279, type: TYPE.LONG, count: 1, inline: long(stripByteCount) }, // StripByteCounts
    { tag: 282, type: TYPE.RATIONAL, count: 1, external: rationalBytes(ppi, 1) }, // XResolution
    { tag: 283, type: TYPE.RATIONAL, count: 1, external: rationalBytes(ppi, 1) }, // YResolution
    { tag: 296, type: TYPE.SHORT, count: 1, inline: short(2) }, // ResolutionUnit = inch
    { tag: 305, type: TYPE.ASCII, count: 0, external: asciiBytes("LUMEN") }, // Software
    { tag: 50706, type: TYPE.BYTE, count: 4, inline: [1, 4, 0, 0] }, // DNGVersion 1.4.0.0
    { tag: 50707, type: TYPE.BYTE, count: 4, inline: [1, 2, 0, 0] }, // DNGBackwardVersion 1.2.0.0
    { tag: 50708, type: TYPE.ASCII, count: 0, external: asciiBytes("LUMEN Enhanced") } // UniqueCameraModel
  ]
  const stripOffsetsEntry = entries.find(e => e.tag === 273)!

  const ifdSize = 2 + entries.length * 12 + 4
  const externalBase = 8 + ifdSize

  // Lay out the external region and record each entry's offset + count.
  let cursor = externalBase
  const externalChunks: Array<{ at: number; bytes: Uint8Array }> = []
  for (const e of entries) {
    if (!e.external) continue
    e.count = e.type === TYPE.ASCII ? e.external.length : e.count
    e.inline = long(cursor)
    externalChunks.push({ at: cursor, bytes: e.external })
    cursor += e.external.length
    if (cursor % 2 === 1) cursor++ // word-align the next value
  }

  const stripOffset = cursor % 2 === 1 ? cursor + 1 : cursor
  stripOffsetsEntry.inline = long(stripOffset)

  const total = stripOffset + stripByteCount
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)

  // Header
  out[0] = 0x4d // 'M'
  out[1] = 0x4d // 'M' → big-endian
  view.setUint16(2, 42, false)
  view.setUint32(4, 8, false) // IFD0 immediately follows the header

  // IFD0
  let p = 8
  view.setUint16(p, entries.length, false)
  p += 2
  for (const e of entries) {
    view.setUint16(p, e.tag, false)
    view.setUint16(p + 2, e.type, false)
    view.setUint32(p + 4, e.count, false)
    const [a, b, c, d] = e.inline!
    out[p + 8] = a
    out[p + 9] = b
    out[p + 10] = c
    out[p + 11] = d
    p += 12
  }
  view.setUint32(p, 0, false) // no next IFD

  // External values
  for (const chunk of externalChunks) out.set(chunk.bytes, chunk.at)

  // Pixel strip: top-down RGB, each 8-bit sample promoted to big-endian uint16.
  let o = stripOffset
  for (let i = 0; i < width * height; i++) {
    const si = i * 4
    for (let ch = 0; ch < 3; ch++) {
      const v = rgba[si + ch]
      out[o++] = v // high byte
      out[o++] = v // low byte (v<<8 | v)
    }
  }

  return new Blob([out as BufferSource], { type: "image/x-adobe-dng" })
}
