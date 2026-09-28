import { crc32, writeU32 } from "@/core/helpers"

/**
 * A PNG chunk with its length and CRC.
 * @param type - The 4-letter chunk type.
 * @param data - The chunk data.
 * @returns The chunk's bytes.
 */
export function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  writeU32(out, 0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.codePointAt(i) ?? 0
  out.set(data, 8)
  writeU32(out, 8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/**
 * PNG scanlines (filter byte 0, then RGB big-endian samples) from RGBA rows, alpha dropped.
 * @param rows - RGBA samples.
 * @param width - Row width in pixels.
 * @param rowCount - Rows.
 * @param bitDepth - 8 or 16.
 * @returns The filtered scanlines.
 */
export function pngScanlines(
  rows: Uint8Array | Uint16Array,
  width: number,
  rowCount: number,
  bitDepth: 8 | 16
): Uint8Array {
  const bps = bitDepth / 8
  const rowBytes = 1 + width * 3 * bps
  const out = new Uint8Array(rowBytes * rowCount)
  for (let y = 0; y < rowCount; y++) {
    let o = y * rowBytes + 1
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      for (let c = 0; c < 3; c++) {
        const v = rows[i + c]
        if (bps === 2) out[o++] = v >> 8
        out[o++] = v & 0xff
      }
    }
  }
  return out
}
