/**
 * The OPFS preview cache of a {@link DisplayImage}: the linear cache's v2 container (same magic, shuffled and deflated
 * RGB halves) with `kind: "display"` in the header and no camera colour, so neither reader takes the other's file.
 */

import { LINEAR_CACHE_MAGIC_V2, MAX_LINEAR_HEADER_BYTES } from "@/core/color/constants"
import type { DisplayImage } from "@/core/color/types"
import { pipeBytes, shuffleHalfRgb, unshuffleHalfRgb } from "./linear-cache-codec.helpers"
import { linearSizeOk } from "./linear-image.helpers"

/**
 * Serialises a display image. Lossless.
 * @param img - The image.
 * @returns The cache blob.
 */
export async function encodeDisplayCache(img: DisplayImage): Promise<Blob> {
  const header = new TextEncoder().encode(
    JSON.stringify({ kind: "display", width: img.width, height: img.height })
  )
  const shuffled = await shuffleHalfRgb(img.data, img.width * img.height)
  const packed = (await pipeBytes(shuffled, new CompressionStream("deflate"), shuffled.length * 2 + 1024))!
  return new Blob([LINEAR_CACHE_MAGIC_V2, new Uint32Array([header.length]), header, packed])
}

/**
 * Reads a cached display image back. The file is untrusted: anything off returns null.
 * @param buffer - The cache file's bytes.
 * @returns The image, or null.
 */
export async function decodeDisplayCache(buffer: ArrayBuffer): Promise<DisplayImage | null> {
  try {
    const start = LINEAR_CACHE_MAGIC_V2.length + 4
    const bytes = new Uint8Array(buffer)
    if (new TextDecoder().decode(bytes.subarray(0, start - 4)) !== LINEAR_CACHE_MAGIC_V2) return null
    const length = new DataView(buffer).getUint32(start - 4, true)
    if (length > MAX_LINEAR_HEADER_BYTES || start + length > bytes.length) return null
    const header = JSON.parse(new TextDecoder().decode(bytes.subarray(start, start + length))) as DisplayImage
    const { kind, width, height } = header
    if (kind !== "display" || !linearSizeOk(width, height)) return null
    const n = width * height
    const raw = await pipeBytes(bytes.slice(start + length), new DecompressionStream("deflate"), n * 6)
    return raw?.length === n * 6 ? { kind, width, height, data: await unshuffleHalfRgb(raw, n) } : null
  } catch {
    return null
  }
}
