import { MAX_CANDIDATES, MIN_JPEG_BYTES } from "@/core/codecs/decode/constants"
import type { JpegRange } from "@/core/codecs/decode/types"

/**
 * Whether a marker byte is a restart marker (RST0-RST7).
 * @param m - The marker byte.
 * @returns True for 0xD0-0xD7.
 */
function isRestart(m: number): boolean {
  return m >= 0xd0 && m <= 0xd7
}

/**
 * Skips 0xFF fill bytes before a marker.
 * @param b - The file's bytes.
 * @param p - Offset of a 0xFF byte.
 * @returns Offset of the 0xFF that directly precedes the marker code.
 */
function skipFillBytes(b: Uint8Array, p: number): number {
  while (b[p + 1] === 0xff && p + 2 < b.length) p++
  return p
}

/**
 * Entropy-coded data: runs until the next marker that is not a stuffed 0x00 or a restart.
 * @param b - The file's bytes.
 * @param p - Offset just past the SOS segment.
 * @returns Offset of the next real marker (or the end).
 */
function skipEntropyData(b: Uint8Array, p: number): number {
  const n = b.length
  while (p + 1 < n) {
    if (b[p] === 0xff) {
      const m = b[p + 1]
      if (m !== 0x00 && !isRestart(m)) break
    }
    p++
  }
  return p
}

/**
 * End (exclusive) of the JPEG stream starting at `start`, or -1 if it is not a well-formed stream.
 * @param b - The file's bytes.
 * @param start - Offset of the SOI marker.
 * @returns The end offset, or -1.
 */
function jpegEnd(b: Uint8Array, start: number): number {
  let p = start + 2 // past SOI
  const n = b.length
  while (p + 1 < n) {
    if (b[p] !== 0xff) return -1
    p = skipFillBytes(b, p)
    const marker = b[p + 1]
    if (marker === 0xd9) return p + 2 // EOI
    if (isRestart(marker) || marker === 0x01) {
      p += 2
      continue
    }
    // SOF3 = lossless JPEG: that is raw sensor data (e.g. Canon CR2's main image), which no
    // browser decodes, not a preview.
    if (marker === 0xc3) return -1
    if (p + 3 >= n) return -1
    const len = (b[p + 2] << 8) | b[p + 3]
    if (len < 2) return -1
    p += 2 + len
    if (marker === 0xda) p = skipEntropyData(b, p)
  }
  return -1
}

/**
 * Every well-formed JPEG stream in the file, largest first.
 * @param b - The file's bytes.
 * @returns The JPEG ranges, largest first.
 */
export function findEmbeddedJpegs(b: Uint8Array): JpegRange[] {
  const out: JpegRange[] = []
  let i = 0
  while (i + 3 < b.length && out.length < MAX_CANDIDATES) {
    if (b[i] === 0xff && b[i + 1] === 0xd8 && b[i + 2] === 0xff) {
      const end = jpegEnd(b, i)
      if (end > 0) {
        if (end - i >= MIN_JPEG_BYTES) out.push({ start: i, end })
        i = end
        continue
      }
    }
    i++
  }
  return out.sort((a, c) => c.end - c.start - (a.end - a.start))
}

/**
 * Reads a JPEG's own EXIF orientation and sets the tag to 1 in these bytes. Browsers turn such a picture while
 * decoding it, even when asked not to, so the tag has to go for the picture to be turned exactly once.
 * @param jpeg - A copy of the JPEG's bytes; changed in place.
 * @returns The orientation it carried, or undefined.
 */
function takeOrientation(jpeg: Uint8Array): number | undefined {
  const view = new DataView(jpeg.buffer, jpeg.byteOffset, jpeg.byteLength)
  const end = view.byteLength
  // The header segments, up to the scan.
  for (let p = 2; p + 4 <= end && view.getUint8(p) === 0xff; p += 2 + view.getUint16(p + 2)) {
    if (view.getUint8(p + 1) === 0xda) break
    const tiff = p + 10
    if (view.getUint8(p + 1) !== 0xe1 || tiff + 8 > end || view.getUint32(p + 4) !== 0x45786966) continue // "Exif"
    const le = view.getUint16(tiff) === 0x4949
    const ifd = tiff + view.getUint32(tiff + 4, le)
    if (ifd + 2 > end) continue
    let entry = ifd + 2
    for (let n = view.getUint16(ifd, le); n > 0 && entry + 12 <= end; n--, entry += 12) {
      if (view.getUint16(entry, le) !== 0x112) continue
      const orientation = view.getUint16(entry + 8, le)
      view.setUint16(entry + 8, 1, le)
      return orientation
    }
  }
  return undefined
}

/**
 * Applies an EXIF orientation (1-8) to a bitmap. Camera previews are stored as the
 * sensor saw them; LibRaw rotates its output, so the fallback has to as well.
 * @param bitmap - The bitmap as stored.
 * @param orientation - The EXIF orientation.
 * @returns The bitmap unchanged, or an upright canvas.
 */
function applyExifOrientation(
  bitmap: ImageBitmap,
  orientation: number | undefined
): ImageBitmap | OffscreenCanvas {
  if (!orientation || orientation === 1 || orientation > 8) return bitmap
  const { width: w, height: h } = bitmap
  const swap = orientation >= 5
  const canvas = new OffscreenCanvas(swap ? h : w, swap ? w : h)
  const ctx = canvas.getContext("2d")
  if (!ctx) return bitmap
  // Standard EXIF transforms (the same matrices browsers use for "from-image").
  const t: Record<number, [number, number, number, number, number, number]> = {
    2: [-1, 0, 0, 1, w, 0],
    3: [-1, 0, 0, -1, w, h],
    4: [1, 0, 0, -1, 0, h],
    5: [0, 1, 1, 0, 0, 0],
    6: [0, 1, -1, 0, h, 0],
    7: [0, -1, -1, 0, h, w],
    8: [0, -1, 1, 0, 0, w]
  }
  ctx.setTransform(...t[orientation])
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return canvas
}

/**
 * Decodes the largest embedded JPEG that the browser accepts, turned upright with the
 * RAW file's EXIF `orientation` (the JPEG's own when the RAW has none). Throws if there is none.
 * @param buffer - The RAW file's bytes.
 * @param orientation - The RAW's EXIF orientation.
 * @returns The upright preview.
 */
export async function decodeEmbeddedPreview(buffer: ArrayBuffer, orientation?: number): Promise<ImageBitmap> {
  const bytes = new Uint8Array(buffer)
  for (const r of findEmbeddedJpegs(bytes).slice(0, 4)) {
    const jpeg = bytes.slice(r.start, r.end)
    const own = takeOrientation(jpeg)
    let bitmap: ImageBitmap
    try {
      bitmap = await createImageBitmap(new Blob([jpeg], { type: "image/jpeg" }), {
        imageOrientation: "none"
      })
    } catch {
      continue // a truncated or exotic stream - try the next one
    }
    const upright = applyExifOrientation(bitmap, orientation ?? own)
    return upright instanceof OffscreenCanvas ? createImageBitmap(upright) : upright
  }
  throw new Error("no decodable embedded JPEG preview")
}
