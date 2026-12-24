/**
 * The OPFS preview cache format of PV2 linear RAW images (ADR-0022): encoding and the checked read back. React-free
 * and worker-safe; the file comes from outside, so everything in it is checked.
 */

import type { LinearCacheMeta, LinearImage, RawColor } from "@/core/color/types"
import {
  HALF_ONE,
  LINEAR_CACHE_MAGIC,
  LINEAR_CACHE_MAGIC_V2,
  MAX_LINEAR_HEADER_BYTES
} from "@/core/color/constants"
import { createSlicer } from "@/core/helpers"
import { linearSizeOk } from "./linear-image.helpers"
import { readMat3 } from "./raw-color.helpers"

/**
 * Splits RGBA half floats into one byte-shuffled RGB buffer (alpha dropped): all low bytes of every R, G, B value
 * first, then all high bytes. Like bytes sit together, which is what lets deflate shrink the exponent bytes well.
 * Sliced so a phone's main thread is handed back during a large image.
 * @param data - Half-float RGBA bits.
 * @param n - Pixel count.
 * @returns `n * 6` bytes: `n * 3` low bytes, then `n * 3` high bytes.
 */
export async function shuffleHalfRgb(data: Uint16Array, n: number): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Uint8Array(n * 6)
  const plane = n * 3
  const tick = createSlicer()
  for (let p = 0; p < n; p++) {
    for (let ch = 0; ch < 3; ch++) {
      const v = data[p * 4 + ch]
      out[p * 3 + ch] = v & 255
      out[plane + p * 3 + ch] = v >> 8
    }
    if ((p & 0x3fff) === 0) await tick()
  }
  return out
}

/**
 * Inverse of {@link shuffleHalfRgb}: rebuilds RGBA half floats, alpha restored to 1.0.
 * @param bytes - The shuffled RGB bytes (`n * 6`).
 * @param n - Pixel count.
 * @returns Half-float RGBA bits.
 */
export async function unshuffleHalfRgb(bytes: Uint8Array, n: number): Promise<Uint16Array> {
  const data = new Uint16Array(n * 4)
  const plane = n * 3
  const tick = createSlicer()
  for (let p = 0; p < n; p++) {
    for (let ch = 0; ch < 3; ch++) data[p * 4 + ch] = bytes[p * 3 + ch] | (bytes[plane + p * 3 + ch] << 8)
    data[p * 4 + 3] = HALF_ONE
    if ((p & 0x3fff) === 0) await tick()
  }
  return data
}

/**
 * Runs bytes through a (de)compression stream, giving up past `limit` output bytes (a corrupt or hostile file must
 * not inflate without bound).
 * @param input - Source bytes.
 * @param stream - A `CompressionStream` or `DecompressionStream`.
 * @param limit - Largest output accepted.
 * @returns The output, or null when it exceeds the limit.
 */
export async function pipeBytes(
  input: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
  limit: number
): Promise<Uint8Array<ArrayBuffer> | null> {
  const writer = stream.writable.getWriter()
  // Not awaited: the write only settles once the reader below drains the stream; a corrupt input errors both ends.
  writer.closed.catch(() => undefined)
  void writer
    .write(input)
    .then(() => writer.close())
    .catch(() => undefined)
  const reader = stream.readable.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.length
  }
  return out
}

/**
 * Serialises a linear image for the OPFS preview cache (format v2): magic `RONALIN2`, header length (u32 LE), JSON
 * header `{ width, height, color, source, fullW?, fullH? }`, then the pixels: RGB half floats (alpha is always 1 and
 * dropped), byte-shuffled as one buffer (all low bytes, then all high bytes) and deflated. Lossless.
 * @param img - The linear image.
 * @param meta - Where it came from (`ahd` final, `half` interim) and the sensor size, when known.
 * @returns The cache blob.
 */
export async function encodeLinearCache(img: LinearImage, meta?: LinearCacheMeta): Promise<Blob> {
  const source = meta?.source ?? img.source ?? "ahd"
  const header = new TextEncoder().encode(
    JSON.stringify({
      width: img.width,
      height: img.height,
      color: img.color,
      source,
      fullW: meta?.fullW ?? img.fullW,
      fullH: meta?.fullH ?? img.fullH
    })
  )
  const shuffled = await shuffleHalfRgb(img.data, img.width * img.height)
  const packed = (await pipeBytes(shuffled, new CompressionStream("deflate"), shuffled.length * 2 + 1024))!
  return new Blob([LINEAR_CACHE_MAGIC_V2, new Uint32Array([header.length]), header, packed])
}

/**
 * Reads a cached linear image back, v2 (shuffled, deflated RGB) or the older v1 (raw RGBA halves). The file is
 * treated as untrusted: wrong magic, oversized header, bad sizes, a short or over-long body or a broken colour block
 * all return null.
 * @param buffer - The cache file's bytes.
 * @returns The linear image (with `source`/`fullW`/`fullH` when the file carries them), or null.
 */
export async function decodeLinearCache(buffer: ArrayBuffer): Promise<LinearImage | null> {
  try {
    const bytes = new Uint8Array(buffer)
    const v2 = readMagic(bytes, LINEAR_CACHE_MAGIC_V2)
    if (!v2 && !readMagic(bytes, LINEAR_CACHE_MAGIC)) return null
    const head = readCacheHeader(bytes, (v2 ? LINEAR_CACHE_MAGIC_V2 : LINEAR_CACHE_MAGIC).length)
    if (!head) return null
    const { width, height, color, end, meta } = head
    const n = width * height
    const data = v2 ? await readShuffledPixels(bytes, end, n) : readRawPixels(buffer, end, n)
    if (!data) return null
    const out: LinearImage = { kind: "linear", width, height, data, color }
    if (v2) applyCacheMeta(out, meta)
    return out
  } catch {
    return null
  }
}

/**
 * Reads and checks the JSON header that follows the magic.
 * @param bytes - The file's bytes.
 * @param magic - Length of the magic string.
 * @returns The checked size and colour, where the pixels start and the raw header fields, or null.
 */
function readCacheHeader(
  bytes: Uint8Array,
  magic: number
): { width: number; height: number; color: RawColor; end: number; meta: Record<string, unknown> } | null {
  if (bytes.length < magic + 4) return null
  const headerLen = new DataView(bytes.buffer, magic, 4).getUint32(0, true)
  if (headerLen > MAX_LINEAR_HEADER_BYTES || magic + 4 + headerLen > bytes.length) return null
  const header: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(magic + 4, magic + 4 + headerLen)))
  if (!header || typeof header !== "object") return null
  const meta = header as Record<string, unknown>
  const { width, height } = meta
  if (typeof width !== "number" || typeof height !== "number" || !linearSizeOk(width, height)) return null
  const color = readCacheColor(meta.color)
  if (!color) return null
  return { width, height, color, end: magic + 4 + headerLen, meta }
}

/**
 * The pixels of a v2 body: inflated (bounded) and un-shuffled.
 * @param bytes - The file's bytes.
 * @param end - Where the body starts.
 * @param n - Pixel count.
 * @returns Half-float RGBA bits, or null when the body is not exactly `n * 6` bytes.
 */
async function readShuffledPixels(bytes: Uint8Array, end: number, n: number): Promise<Uint16Array | null> {
  const raw = await pipeBytes(bytes.slice(end), new DecompressionStream("deflate"), n * 6)
  return raw?.length === n * 6 ? unshuffleHalfRgb(raw, n) : null
}

/**
 * The pixels of a v1 body: raw RGBA half floats.
 * @param buffer - The file.
 * @param end - Where the body starts.
 * @param n - Pixel count.
 * @returns Half-float RGBA bits, or null when the body is too short.
 */
function readRawPixels(buffer: ArrayBuffer, end: number, n: number): Uint16Array | null {
  // Pad so the pixel data starts 2-byte aligned (a Uint16Array view needs it).
  const start = end + (end % 2)
  if (buffer.byteLength - start < n * 8) return null
  return new Uint16Array(buffer.slice(start, start + n * 8))
}

/**
 * Copies the optional v2 header fields (`source`, sensor size) that pass their checks onto the image.
 * @param out - The image being rebuilt.
 * @param meta - The raw header fields.
 */
function applyCacheMeta(out: LinearImage, meta: Record<string, unknown>): void {
  const { source, fullW, fullH } = meta
  if (source === "ahd" || source === "half") out.source = source
  if (typeof fullW === "number" && typeof fullH === "number" && linearSizeOk(fullW, fullH)) {
    out.fullW = fullW
    out.fullH = fullH
  }
}

/**
 * Whether the file starts with a magic string.
 * @param bytes - The file's bytes.
 * @param magic - The expected prefix.
 * @returns True on a match.
 */
function readMagic(bytes: Uint8Array, magic: string): boolean {
  return bytes.length >= magic.length && new TextDecoder().decode(bytes.subarray(0, magic.length)) === magic
}

/**
 * Validates and rebuilds the colour block of a cache header.
 * @param color - The untrusted header value.
 * @returns A sanitised colour, or null when anything is off.
 */
function readCacheColor(color: unknown): RawColor | null {
  const c = color as Partial<Record<keyof RawColor, unknown>> | null
  const m =
    c && Array.isArray(c.camToSrgb)
      ? readMat3([0, 3, 6].map(i => (c.camToSrgb as unknown[]).slice(i, i + 3)))
      : null
  /**
   * Whether a header value is a finite number in range.
   * @param v - The value.
   * @param lo - Lower bound.
   * @param hi - Upper bound.
   * @returns True when valid.
   */
  const num = (v: unknown, lo: number, hi: number): v is number =>
    typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi
  if (
    !m ||
    !num(c!.asShotKelvin, 1000, 50000) ||
    !num(c!.asShotTint, -150, 150) ||
    !num(c!.baselineExposure, -8, 8)
  )
    return null
  return {
    camToSrgb: m,
    asShotKelvin: c!.asShotKelvin,
    asShotTint: c!.asShotTint,
    baselineExposure: c!.baselineExposure
  }
}
