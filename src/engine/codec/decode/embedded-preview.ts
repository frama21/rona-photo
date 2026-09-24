/**
 * The largest JPEG embedded in a RAW file - the fallback when LibRaw cannot run.
 *
 * Nearly every RAW format (NEF, CR2, CR3, ARW, DNG, RW2, ORF, RAF, PEF…) carries a
 * camera-rendered JPEG preview, often full size. Phone browsers can fail to start
 * LibRaw's threaded WASM (shared memory needs a cross-origin-isolated page, and mobile
 * memory limits are tight); without this, a RAW import there would simply never
 * finish. The preview is 8-bit and camera-rendered, so Develop edits it like a JPEG -
 * worse than a real demosaic, far better than no photo.
 *
 * Parsing is a bounded walk over JPEG marker segments (untrusted input: every read is
 * range-checked, and candidates and scanned bytes are capped).
 */

const MAX_CANDIDATES = 32
/** Smaller streams are thumbnails; a usable preview is bigger than this. */
const MIN_JPEG_BYTES = 16 * 1024

export interface JpegRange {
  start: number
  end: number // exclusive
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
    let marker = b[p + 1]
    while (marker === 0xff && p + 2 < n) {
      p++ // fill bytes
      marker = b[p + 1]
    }
    if (marker === 0xd9) return p + 2 // EOI
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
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
    if (marker === 0xda) {
      // Entropy-coded data: runs until the next marker that is not a stuffed 0x00 or a restart.
      while (p + 1 < n) {
        if (b[p] === 0xff) {
          const m = b[p + 1]
          if (m !== 0x00 && !(m >= 0xd0 && m <= 0xd7)) break
        }
        p++
      }
    }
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
 * Applies an EXIF orientation (1-8) to a bitmap. Camera previews are stored as the
 * sensor saw them; LibRaw rotates its output, so the fallback has to as well.
 * @param bitmap - The bitmap as stored.
 * @param orientation - The EXIF orientation.
 * @returns The bitmap unchanged, or an upright canvas.
 */
export function applyExifOrientation(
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
 * RAW file's EXIF `orientation`. Throws if there is none.
 * @param buffer - The RAW file's bytes.
 * @param orientation - The RAW's EXIF orientation.
 * @returns The upright preview.
 */
export async function decodeEmbeddedPreview(buffer: ArrayBuffer, orientation?: number): Promise<ImageBitmap> {
  const bytes = new Uint8Array(buffer)
  for (const r of findEmbeddedJpegs(bytes).slice(0, 4)) {
    let bitmap: ImageBitmap
    try {
      // "none": the RAW's own orientation is applied below; a stray tag inside the
      // preview must not rotate it a second time.
      bitmap = await createImageBitmap(new Blob([bytes.subarray(r.start, r.end)], { type: "image/jpeg" }), {
        imageOrientation: "none"
      })
    } catch {
      continue // a truncated or exotic stream - try the next one
    }
    const upright = applyExifOrientation(bitmap, orientation)
    return upright instanceof OffscreenCanvas ? createImageBitmap(upright) : upright
  }
  throw new Error("no decodable embedded JPEG preview")
}
