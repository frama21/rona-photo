/**
 * Image decoding: native browser decode first, TIFF via UTIF, RAW via
 * libraw-wasm (PRD FR-CAT-002, Phase 3). Decode failures are flagged, never
 * fatal to an import batch (TDD §14.1).
 */

import type { IFD } from "utif"
import { fileExtension } from "../helpers/formats.helpers"
import { RAW_EXTENSIONS } from "@/core/codecs/decode/constants/formats.constants"
import type { DecodeResult } from "@/core/codecs/decode/types/decode-image.types"
import type { LinearImage } from "@/core/color/types/raw-color.types"
import type { DecodeOptions } from "@/core/codecs/decode/types/decode-queue.types"
import { MAX_TIFF_IFDS, MAX_TIFF_MEGAPIXELS } from "@/core/codecs/decode/constants/decode-image.constants"

export class UnsupportedFormatError extends Error {
  constructor(
    message: string,
    public readonly reason: "raw" | "undecodable"
  ) {
    super(message)
    this.name = "UnsupportedFormatError"
  }
}

/**
 * Whether a file name has a RAW extension.
 * @param fileName - The file name.
 * @returns True for a RAW file.
 */
export function isRawFile(fileName: string): boolean {
  return RAW_EXTENSIONS.has(fileExtension(fileName))
}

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
 * Decodes the largest page of a TIFF with UTIF, after validating its IFD chain and pixel budget.
 * @param file - The TIFF file.
 * @returns The decoded bitmap.
 */
async function decodeTiff(file: File): Promise<ImageBitmap> {
  const UTIF = await import("utif")
  const buffer = await file.arrayBuffer()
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
 * Decodes a RAW through LibRaw; if LibRaw cannot run or crashes, falls back to the camera's embedded JPEG preview.
 * @param file - The RAW file.
 * @param quality - `import` for the fast preview, `full` for a full demosaic.
 * @param maxDim - Longest side of the rendered/linear image (omit for full size).
 * @param opts - Cancellation and priority of a full decode.
 * @returns The decoded bitmap with full sensor size, EXIF and (PV2) the linear image.
 */
async function decodeRaw(
  file: File,
  quality: "import" | "full",
  maxDim?: number,
  opts: DecodeOptions = {}
): Promise<DecodeResult> {
  try {
    const { decodeRawForImport, decodeRawFull } = await import("./raw-decoder.service")
    const result =
      quality === "full" ? await decodeRawFull(file, maxDim, opts) : await decodeRawForImport(file, maxDim)
    return {
      linear: result.linear,
      rawColor: result.rawColor,
      bitmap: result.bitmap,
      width: result.bitmap.width,
      height: result.bitmap.height,
      fullWidth: result.fullWidth || result.bitmap.width,
      fullHeight: result.fullHeight || result.bitmap.height,
      exif: result.exif
    }
  } catch (err) {
    if (opts.signal?.aborted || (err as Error)?.name === "AbortError") throw err // superseded, not broken: no fallback to run
    // LibRaw could not run or crashed (typically a phone browser): use the camera's own
    // embedded JPEG preview so the photo still imports and opens, instead of failing.
    try {
      const { decodeEmbeddedPreview } = await import("../helpers/embedded-preview.helpers")
      const { extractExif } = await import("../../exif/helpers/extract-exif.helpers")
      const orientation = (await extractExif(file).catch(() => undefined))?.orientation
      const bitmap = await decodeEmbeddedPreview(await file.arrayBuffer(), orientation)
      console.warn(`RONA: "${file.name}" uses its embedded preview - ${(err as Error).message}`)
      return { bitmap, width: bitmap.width, height: bitmap.height }
    } catch {
      throw new UnsupportedFormatError(`RAW decode failed for "${file.name}": ${(err as Error).message}`, "raw")
    }
  }
}

/**
 * Decodes an image file into an ImageBitmap.
 * RAW files decode through libraw-wasm; `quality` picks the fast embedded
 * preview ('import') or a full demosaic ('full', for Develop/Export).
 * Throws UnsupportedFormatError for undecodable formats.
 * @param file - The image file.
 * @param quality - `import` for a fast preview, `full` for editing and export.
 * @param maxDim - RAW only: longest side of the rendered (import) or linear (full) image; omit for full size.
 * @param opts - RAW only: a signal aborted when the result is no longer needed, and the decode's priority.
 * @returns The decoded bitmap and its dimensions.
 */
export async function decodeImageFile(
  file: File,
  quality: "import" | "full" = "full",
  maxDim?: number,
  opts: DecodeOptions = {}
): Promise<DecodeResult> {
  const ext = fileExtension(file.name)

  if (RAW_EXTENSIONS.has(ext)) {
    return decodeRaw(file, quality, maxDim, opts)
  }

  if (ext === "tif" || ext === "tiff") {
    try {
      const bitmap = await decodeTiff(file)
      return { bitmap, width: bitmap.width, height: bitmap.height }
    } catch {
      // fall through to native attempt (some browsers decode TIFF natively)
    }
  }

  try {
    const bitmap = await createImageBitmap(file)
    return { bitmap, width: bitmap.width, height: bitmap.height }
  } catch {
    // Only Safari decodes HEIC natively; elsewhere use libheif.
    if (ext === "heic" || ext === "heif") {
      try {
        const { decodeHeic } = await import("./heic-decoder.service")
        const bitmap = await decodeHeic(file)
        return { bitmap, width: bitmap.width, height: bitmap.height }
      } catch (err) {
        throw new UnsupportedFormatError(
          `HEIC decode failed for "${file.name}": ${(err as Error).message}`,
          "undecodable"
        )
      }
    }
    throw new UnsupportedFormatError(`This browser cannot decode "${file.name}" (.${ext})`, "undecodable")
  }
}

/**
 * Decodes a RONA best-effort enhanced `.DNG`. That file is a plain 16-bit RGB
 * TIFF (see `encodeDngBestEffort`), so it must go through the TIFF path — its
 * `.dng` extension would otherwise route to libraw, which rejects it as a
 * non-CFA raw. Callers pass one only when `image.enhanced` is set.
 * @param blob - The enhanced DNG's bytes.
 * @returns The decoded bitmap.
 */
export async function decodeEnhancedDng(blob: Blob): Promise<ImageBitmap> {
  const decoded = await decodeImageFile(new File([blob], "enhanced.tiff", { type: "image/tiff" }), "full")
  return decoded.bitmap
}

/**
 * The half-size linear decode used as an interim editable source while the AHD decode runs (lazy, like
 * `decodeRawFull`).
 * @param file - The RAW file.
 * @param maxDim - Longest side of the result.
 * @param opts - Abort signal and priority.
 * @returns The linear image and the sensor size.
 */
export async function decodeRawInterim(
  file: File,
  maxDim: number,
  opts?: DecodeOptions
): Promise<{ linear: LinearImage; fullWidth: number; fullHeight: number }> {
  const { decodeRawHalfLinear } = await import("./raw-decoder.service")
  return decodeRawHalfLinear(file, maxDim, opts)
}
