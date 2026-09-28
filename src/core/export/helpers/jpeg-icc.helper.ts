/**
 * The ICC profile embedded in a JPEG (APP2 `ICC_PROFILE` chunks joined in order), or null when there is none.
 * @param jpeg - The file's bytes.
 * @returns The profile bytes, or null.
 */
export function jpegIccProfile(jpeg: Uint8Array): Uint8Array | null {
  const chunks: Array<{ seq: number; data: Uint8Array }> = []
  let o = 2
  while (o + 4 <= jpeg.length && jpeg[o] === 0xff) {
    const marker = jpeg[o + 1]
    if (marker === 0xda || marker === 0xd9) break // image data: no more headers
    const len = (jpeg[o + 2] << 8) | jpeg[o + 3]
    if (len < 2 || o + 2 + len > jpeg.length) break
    const seg = jpeg.subarray(o + 4, o + 2 + len)
    if (marker === 0xe2 && seg.length > 14 && String.fromCodePoint(...seg.subarray(0, 11)) === "ICC_PROFILE")
      chunks.push({ seq: seg[12], data: seg.subarray(14) })
    o += 2 + len
  }
  if (chunks.length === 0) return null
  chunks.sort((a, b) => a.seq - b.seq)
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.data.length, 0))
  let at = 0
  for (const c of chunks) {
    out.set(c.data, at)
    at += c.data.length
  }
  return out
}

/**
 * Whether an ICC profile describes sRGB, by its description text (ASCII `desc` or UTF-16 `mluc`), so a decoder that
 * does no colour management still produces the pixels a colour-managed browser would.
 * @param icc - The profile.
 * @returns True for an sRGB profile.
 */
export function isSrgbProfile(icc: Uint8Array): boolean {
  if (icc.length < 132 || String.fromCodePoint(...icc.subarray(16, 20)) !== "RGB ") return false
  const count = new DataView(icc.buffer, icc.byteOffset).getUint32(128)
  for (let i = 0; i < count && 132 + i * 12 + 12 <= icc.length; i++) {
    const t = 132 + i * 12
    if (String.fromCodePoint(...icc.subarray(t, t + 4)) !== "desc") continue
    const dv = new DataView(icc.buffer, icc.byteOffset)
    const off = dv.getUint32(t + 4)
    const size = dv.getUint32(t + 8)
    const tag = icc.subarray(off, Math.min(icc.length, off + size))
    const ascii = String.fromCodePoint(...tag)
    const utf16 = String.fromCodePoint(
      ...Array.from({ length: tag.length >> 1 }, (_, k) => (tag[2 * k] << 8) | tag[2 * k + 1])
    )
    return /sRGB/i.test(ascii) || /sRGB/i.test(utf16)
  }
  return false
}
