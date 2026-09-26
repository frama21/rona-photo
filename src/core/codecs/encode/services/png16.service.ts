/**
 * Minimal 16-bit RGB PNG encoder (FR-EXP-001 "PNG 8/16-bit"). The browser's
 * canvas encoders top out at 8-bit, so for true 16-bit we hand-write the
 * container from the renderer's float readback.
 *
 * IDAT is zlib-compressed with the native `CompressionStream('deflate')`, which
 * emits RFC1950 zlib exactly as PNG wants — so no pako/fflate dependency. If
 * CompressionStream is unavailable the caller catches `HighBitDepthUnsupported`
 * and falls back to the 8-bit path.
 */
import { crc32, writeU32 } from "@/core/helpers"
import { setPngResolution } from "../helpers/resolution.helper"

/** Thrown when this environment cannot produce 16-bit output; caller degrades. */
class HighBitDepthUnsupported extends Error {
  constructor(what: string) {
    super(`High bit depth unsupported: ${what}`)
    this.name = "HighBitDepthUnsupported"
  }
}

/**
 * Quantize a 0..1 float to a 16-bit sample.
 * @param v - The float sample.
 * @returns The 16-bit sample.
 */
function to16(v: number): number {
  return Math.round(Math.min(1, Math.max(0, v)) * 65535)
}

/**
 * A PNG chunk with its length and CRC.
 * @param type - The 4-letter chunk type.
 * @param data - The chunk data.
 * @returns The chunk's bytes.
 */
function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  writeU32(out, 0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  writeU32(out, 8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/**
 * zlib-compresses PNG image data.
 * @param raw - The filtered scanlines.
 * @returns The compressed data.
 */
async function deflate(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === "undefined") {
    throw new HighBitDepthUnsupported("CompressionStream")
  }
  const stream = new Blob([raw as BufferSource]).stream().pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/**
 * Encodes RGBA float pixels (bottom-up, from `readFloatRGBA`) as a 16-bit RGB
 * PNG at `ppi`. Alpha is dropped (opaque RGB), matching the 8-bit export.
 * @param rgbaFloat - RGBA float pixels, bottom row first.
 * @param width - Width in pixels.
 * @param height - Height in pixels.
 * @param ppi - Resolution to record.
 * @returns The PNG as a blob.
 */
export async function encodePng16(
  rgbaFloat: Float32Array,
  width: number,
  height: number,
  ppi: number
): Promise<Blob> {
  // IHDR: bit depth 16, color type 2 (truecolor RGB).
  const ihdr = new Uint8Array(13)
  writeU32(ihdr, 0, width)
  writeU32(ihdr, 4, height)
  ihdr[8] = 16 // bit depth
  ihdr[9] = 2 // color type RGB
  ihdr[10] = 0 // deflate
  ihdr[11] = 0 // filter method
  ihdr[12] = 0 // no interlace

  // Raw scanlines: each row is a 0x00 filter byte then big-endian u16 RGB.
  // readFloatRGBA is bottom-up, so output row y reads float row (height-1-y).
  const rowBytes = 1 + width * 6
  const raw = new Uint8Array(height * rowBytes)
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y
    let o = y * rowBytes + 1 // skip filter byte (0x00)
    const base = srcRow * width * 4
    for (let x = 0; x < width; x++) {
      const i = base + x * 4
      const r = to16(rgbaFloat[i])
      const g = to16(rgbaFloat[i + 1])
      const b = to16(rgbaFloat[i + 2])
      raw[o++] = r >> 8
      raw[o++] = r & 0xff
      raw[o++] = g >> 8
      raw[o++] = g & 0xff
      raw[o++] = b >> 8
      raw[o++] = b & 0xff
    }
  }

  const compressed = await deflate(raw)
  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const chunks = [
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", new Uint8Array(0))
  ]
  const total = chunks.reduce((n, c) => n + c.length, 0)
  const png = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    png.set(c, off)
    off += c.length
  }
  // Reuse the existing pHYs stamper for resolution.
  const withRes = setPngResolution(png, Math.round(ppi))
  return new Blob([withRes as BufferSource], { type: "image/png" })
}
