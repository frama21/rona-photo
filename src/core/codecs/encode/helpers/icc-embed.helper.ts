/**
 * Embeds an ICC profile into an encoded JPEG (APP2 "ICC_PROFILE") or PNG (iCCP
 * chunk) so a wide-gamut export (color-convert.ts) is interpreted correctly.
 * Our profiles are a couple of KB, well under the single-APP2 limit, so no
 * multi-segment split is needed.
 */
import { crc32, u16, writeU32 } from "@/core/helpers"

const SOI = 0xffd8
const ICC_ID = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00] // "ICC_PROFILE\0"

/**
 * Inserts an APP2 ICC segment after SOI and any leading APPn segments.
 * @param jpeg - The JPEG's bytes.
 * @param profile - The ICC profile.
 * @returns The JPEG with the profile, or the input when it can't be embedded.
 */
export function injectJpegIcc(jpeg: Uint8Array, profile: Uint8Array): Uint8Array {
  if (jpeg.length < 4 || u16(jpeg, 0) !== SOI) return jpeg
  // 2 (length) + 12 (id) + 1 (seq) + 1 (count) + profile must fit a 16-bit length.
  if (profile.length + 16 > 0xffff) return jpeg

  // Insert after SOI, past any existing APPn (0xFFE0..0xFFEF) segments.
  let insertAt = 2
  while (insertAt + 4 <= jpeg.length && jpeg[insertAt] === 0xff) {
    const marker = u16(jpeg, insertAt)
    if (marker >= 0xffe0 && marker <= 0xffef) {
      insertAt += 2 + u16(jpeg, insertAt + 2)
    } else break
  }

  const segLen = 16 + profile.length // excludes the 2-byte marker, includes length field
  const seg = new Uint8Array(2 + segLen)
  seg[0] = 0xff
  seg[1] = 0xe2 // APP2
  seg[2] = (segLen >> 8) & 0xff
  seg[3] = segLen & 0xff
  seg.set(ICC_ID, 4)
  seg[16] = 1 // sequence number (1-based)
  seg[17] = 1 // total segment count
  seg.set(profile, 18)

  const out = new Uint8Array(jpeg.length + seg.length)
  out.set(jpeg.subarray(0, insertAt), 0)
  out.set(seg, insertAt)
  out.set(jpeg.subarray(insertAt), insertAt + seg.length)
  return out
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/**
 * zlib-compresses bytes with CompressionStream.
 * @param data - The bytes.
 * @returns The compressed bytes, or null when CompressionStream is unavailable.
 */
async function zlibDeflate(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null
  const stream = new Blob([data as BufferSource]).stream().pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/**
 * Inserts an `iCCP` chunk (zlib-compressed profile) right after IHDR. Returns the
 * PNG unchanged when CompressionStream is unavailable (graceful — the pixels are
 * still converted, only the tag is missing).
 * @param png - The PNG's bytes.
 * @param profile - The ICC profile.
 * @returns The PNG with the profile, or unchanged.
 */
export async function injectPngIcc(png: Uint8Array, profile: Uint8Array): Promise<Uint8Array> {
  if (png.length < 8 || !PNG_SIGNATURE.every((b, i) => png[i] === b)) return png
  const compressed = await zlibDeflate(profile)
  if (!compressed) return png

  const name = "LUMEN" // profile name (Latin-1, 1..79 bytes)
  const data = new Uint8Array(name.length + 2 + compressed.length)
  let o = 0
  for (let i = 0; i < name.length; i++) data[o++] = name.charCodeAt(i)
  data[o++] = 0 // null separator
  data[o++] = 0 // compression method: deflate
  data.set(compressed, o)

  const chunk = new Uint8Array(12 + data.length)
  writeU32(chunk, 0, data.length)
  chunk.set([0x69, 0x43, 0x43, 0x50], 4) // 'iCCP'
  chunk.set(data, 8)
  writeU32(chunk, 8 + data.length, crc32(chunk.subarray(4, 8 + data.length)))

  // IHDR is always first: 8 sig + 4 len + 4 type + 13 data + 4 crc = 33.
  const insertAt = 8 + 12 + 13
  const out = new Uint8Array(png.length + chunk.length)
  out.set(png.subarray(0, insertAt), 0)
  out.set(chunk, insertAt)
  out.set(png.subarray(insertAt), insertAt + chunk.length)
  return out
}
