/**
 * TIFF through UTIF: the guarded 8-bit bitmap decode, and the raw 16-bit / float samples for the high-precision path.
 * A TIFF is untrusted: its page chain and declared size are checked before UTIF allocates anything.
 */

import type * as Utif from "utif"
import type { IFD } from "utif"
import { MAX_TIFF_IFDS, MAX_TIFF_MEGAPIXELS } from "@/core/codecs/decode/constants"
import type { Raster } from "@/core/codecs/decode/types"
import { fromHalf, iccColorTransform, namedColorTransform } from "@/core/color/helpers"

/**
 * First array value of a UTIF tag (e.g. t256 ImageWidth), or 0 if absent.
 * @param ifd - The parsed IFD.
 * @param tag - The tag key, e.g. `t256`.
 * @returns The value, or 0.
 */
function tagValue(ifd: IFD, tag: string): number {
  const v = ifd[tag]
  return Array.isArray(v) && typeof v[0] === "number" ? v[0] : 0
}

/**
 * Pre-scans a TIFF's IFD linked list before handing the buffer to UTIF.
 *
 * UTIF.decode walks the chain with an unbounded `while(true)`, reading each
 * next-IFD offset straight from the file with no cycle detection (UTIF.js:92-96).
 * A crafted next-offset that points back at an earlier IFD spins forever on the
 * main thread — an unrecoverable hang the surrounding try/catch can never catch,
 * because an infinite loop never throws. We walk the chain ourselves with a
 * visited-offset set, a hard IFD cap, and a bounds check on every read, throwing
 * on a bad chain so decodeImageFile falls back to the native decoder.
 *
 * Classic TIFF only (magic 42); BigTIFF (43) — which UTIF cannot decode either —
 * is rejected here and left to the native fallback.
 * @param buffer - The TIFF file's bytes.
 */
export function validateTiffChain(buffer: ArrayBuffer): void {
  const view = new DataView(buffer)
  if (view.byteLength < 8) throw new Error("Truncated TIFF header")
  const bom = view.getUint16(0, false)
  const le = bom === 0x4949 // "II"; big-endian "MM" is 0x4d4d
  if (!le && bom !== 0x4d4d) throw new Error("Not a TIFF (bad byte-order mark)")
  if (view.getUint16(2, le) !== 42) throw new Error("Unsupported TIFF (not classic magic 42)")

  let offset = view.getUint32(4, le)
  const seen = new Set<number>()
  let pages = 0
  while (offset !== 0) {
    if (offset < 8 || offset + 2 > view.byteLength) throw new Error("TIFF IFD offset out of bounds")
    if (seen.has(offset)) throw new Error("Cyclic TIFF IFD chain")
    seen.add(offset)
    if (++pages > MAX_TIFF_IFDS) throw new Error(`TIFF has too many IFDs (> ${MAX_TIFF_IFDS})`)
    const entryCount = view.getUint16(offset, le)
    const nextPtr = offset + 2 + entryCount * 12
    if (nextPtr + 4 > view.byteLength) throw new Error("TIFF IFD entries out of bounds")
    offset = view.getUint32(nextPtr, le)
  }
}

/**
 * The largest page of a TIFF (not yet pixel-decoded), after validating the chain and the pixel budget.
 * @param UTIF - The library.
 * @param buffer - The file's bytes.
 * @returns The page and its stored size.
 */
function largestPage(UTIF: typeof Utif, buffer: ArrayBuffer): { page: IFD; width: number; height: number } {
  validateTiffChain(buffer)
  const ifds = UTIF.decode(buffer)
  if (!ifds.length) throw new Error("No TIFF pages found")

  // Pick the largest page from the *declared* dimensions (t256/t257, populated by
  // decode()'s tag parse) WITHOUT decoding every page — decoding all IFDs is a
  // multi-page amplification DoS. Only the winning page is pixel-decoded.
  let page = ifds[0]
  let bestArea = -1
  for (const ifd of ifds) {
    const area = tagValue(ifd, "t256") * tagValue(ifd, "t257")
    if (area > bestArea) {
      bestArea = area
      page = ifd
    }
  }

  const width = tagValue(page, "t256")
  const height = tagValue(page, "t257")
  if (width <= 0 || height <= 0) throw new Error("TIFF page has no usable dimensions")
  if (width * height > MAX_TIFF_MEGAPIXELS * 1_000_000) {
    throw new Error(`TIFF page too large (${width}×${height} exceeds ${MAX_TIFF_MEGAPIXELS} MP)`)
  }
  return { page, width, height }
}

/**
 * Decodes the largest page of a TIFF with UTIF to 8 bits.
 * @param file - The TIFF file.
 * @returns The decoded bitmap.
 */
export async function decodeTiff(file: File): Promise<ImageBitmap> {
  const UTIF = await import("utif")
  const buffer = await file.arrayBuffer()
  const { page, width, height } = largestPage(UTIF, buffer)
  UTIF.decodeImage(buffer, page)
  const rgba = UTIF.toRGBA8(page)
  const imageData = new ImageData(
    new Uint8ClampedArray(rgba.buffer) as Uint8ClampedArray<ArrayBuffer>,
    width,
    height
  )
  return createImageBitmap(imageData)
}

/**
 * Whether the TIFF goes through the raster path (header only, no pixels): more than 8 bits, or an orientation or ICC
 * profile to apply.
 * @param buffer - The file's bytes.
 * @param asStored - The photo was imported before orientation and profile were applied: only the bit depth counts.
 * @returns True when the raster path is worth taking; false also for a file that cannot be parsed.
 */
export async function tiffNeedsRaster(buffer: ArrayBuffer, asStored = false): Promise<boolean> {
  try {
    const UTIF = await import("utif")
    const { page } = largestPage(UTIF, buffer)
    return tagValue(page, "t258") > 8 || (!asStored && (tagValue(page, "t274") > 1 || page.t34675 !== undefined))
  } catch {
    return false
  }
}

/**
 * The samples of a decompressed page as numbers.
 * @param bytes - UTIF's page bytes: 16-bit samples are always little-endian there, floats keep the file's order.
 * @param bits - 16 or 32.
 * @param float - IEEE samples.
 * @param le - The file's byte order.
 * @param count - Sample count.
 * @returns The samples.
 */
function samples(
  bytes: Uint8Array,
  bits: number,
  float: boolean,
  le: boolean,
  count: number
): Uint16Array | Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bits === 32) return Float32Array.from({ length: count }, (_, i) => view.getFloat32(i * 4, le))
  if (float) return Float32Array.from({ length: count }, (_, i) => fromHalf(view.getUint16(i * 2, true)))
  const out = new Uint16Array(count)
  for (let i = 0; i < count; i++) out[i] = view.getUint16(i * 2, true)
  return out
}

/**
 * Whether UTIF unpacks this page's samples correctly: chunky grey or RGB, unsigned 16-bit or IEEE float.
 * @param page - The page.
 * @param le - The file's byte order.
 * @returns True when it can be read.
 */
function layoutSupported(page: IFD, le: boolean): boolean {
  const bits = tagValue(page, "t258")
  const float = tagValue(page, "t339") === 3
  const predictor = tagValue(page, "t317")
  // UTIF byte-swaps and un-predicts 16-bit data by image rows, which is wrong inside tiles.
  const tiledNeedsRows = page.t322 !== undefined && (!le || predictor === 2)
  return (
    (bits === 16 || (bits === 32 && float)) &&
    (page.t258 as number[]).every(b => b === bits) &&
    tagValue(page, "t262") <= 2 &&
    tagValue(page, "t284") !== 2 &&
    predictor !== 3 &&
    !(float && predictor === 2) &&
    !tiledNeedsRows
  )
}

/**
 * The samples of a TIFF, with its Orientation and ICC profile: all of them when there are more than 8 bits, laid out
 * and in a colour space read here; else UTIF's 8-bit expansion, when there is something to apply to it.
 * @param buffer - The file's bytes.
 * @param asStored - Ignore Orientation and ICC, as for a photo imported before they were applied.
 * @returns The raster, or null when the 8-bit path shows the file just as well. Floats without a profile are linear
 * light.
 */
export async function tiffRaster(buffer: ArrayBuffer, asStored = false): Promise<Raster | null> {
  const UTIF = await import("utif")
  const { page, width, height } = largestPage(UTIF, buffer)
  const le = new Uint8Array(buffer)[0] === 0x49
  const turn = tagValue(page, "t274")
  const orientation = !asStored && turn >= 1 && turn <= 8 ? turn : 1
  const icc = asStored ? undefined : (page.t34675 as number[] | undefined)
  const profile = icc ? iccColorTransform(new Uint8Array(icc)) : null
  const bits = tagValue(page, "t258")
  const photometric = tagValue(page, "t262")
  const channels = tagValue(page, "t277") || (photometric === 2 ? 3 : 1)
  const float = tagValue(page, "t339") === 3
  const color = !icc && float ? namedColorTransform("srgb", "linear") : profile
  const samplesFit = photometric === 2 ? channels >= 3 : channels <= 2
  if (layoutSupported(page, le) && samplesFit && color !== undefined) {
    UTIF.decodeImage(buffer, page)
    // Like the 8-bit path (UTIF), a 4th colour sample is alpha; ExtraSamples 1 says it is premultiplied into the colour.
    const hasAlpha = photometric === 2 ? channels === 4 : channels === 2
    const alpha = tagValue(page, "t338") === 1 ? "premultiplied" : "straight"
    return {
      ...(hasAlpha ? { alpha } : {}),
      width,
      height,
      bits,
      channels,
      data: samples(page.data as Uint8Array, bits, float, le, width * height * channels),
      stride: width * channels,
      max: float ? 1 : 65535,
      inverted: photometric === 0,
      orientation,
      color
    }
  }
  if (orientation === 1 && !profile) return null
  UTIF.decodeImage(buffer, page)
  const data = UTIF.toRGBA8(page)
  const rgba = { bits: 8, channels: 4, max: 255, alpha: "straight" as const }
  return { ...rgba, width, height, data, stride: width * 4, orientation, color: profile ?? null }
}
