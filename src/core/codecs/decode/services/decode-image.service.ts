/**
 * Image decoding: native browser decode first, TIFF via UTIF, RAW via
 * libraw-wasm (PRD FR-CAT-002, Phase 3). Decode failures are flagged, never
 * fatal to an import batch (TDD §14.1).
 */

import { fileExtension, isLinearDng, rasterFormat } from "../helpers"
import { RAW_EXTENSIONS } from "@/core/codecs/decode/constants"
import { decodeDisplayImage } from "./display-image.service"
import { markRawDecodeFailed, rawDecodeFailed } from "./raw-failures.service"
import { decodeTiff } from "./tiff-decoder.service"
import type { DecodeOptions, DecodeResult, RasterFormat } from "@/core/codecs/decode/types"
import type { LinearImage } from "@/core/color/types"

export { validateTiffChain } from "./tiff-decoder.service"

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
    if (rawDecodeFailed(opts.photoId)) throw new Error("it already failed this session")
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
    markRawDecodeFailed(opts.photoId)
    // LibRaw could not run or crashed (typically a phone browser): use the camera's own
    // embedded JPEG preview so the photo still imports and opens, instead of failing.
    try {
      const { decodeEmbeddedPreview } = await import("../helpers/embedded-preview.helpers")
      const { extractExif } = await import("../../exif/helpers/extract-exif.helpers")
      const orientation = (await extractExif(file).catch(() => undefined))?.orientation
      const bitmap = await decodeEmbeddedPreview(await file.arrayBuffer(), orientation)
      console.warn(`RONA: "${file.name}" uses its embedded preview - ${(err as Error).message}`)
      return { bitmap, width: bitmap.width, height: bitmap.height, fromEmbeddedPreview: true }
    } catch {
      throw new UnsupportedFormatError(`RAW decode failed for "${file.name}": ${(err as Error).message}`, "raw")
    }
  }
}

/**
 * Decodes an image file into an ImageBitmap.
 * RAW files decode through libraw-wasm; `quality` picks the fast embedded
 * preview ('import') or a full demosaic ('full', for Develop/Export). TIFF, HEIF, JPEG XL and JPEG 2000 with more
 * than 8 bits also give a half-float `display` image.
 * Throws UnsupportedFormatError for undecodable formats.
 * @param file - The image file.
 * @param quality - `import` for a fast preview, `full` for editing and export.
 * @param maxDim - RAW and high-precision files: longest side of the rendered or half-float image; omit for full size.
 *   Other files come at full size.
 * @param opts - A signal aborted when the result is no longer needed, and the decode's priority.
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

  const format = rasterFormat(file.name)
  if (format) {
    const result = await decodeDisplayImage(file, format, quality, maxDim, opts)
    if (result) return result
  }
  return decodeEightBit(file, format)
}

/**
 * The 8-bit decode: UTIF for TIFF, else the browser, else libheif.
 * @param file - The image file.
 * @param format - Its raster format, or null.
 * @returns The bitmap and its dimensions.
 */
async function decodeEightBit(file: File, format: RasterFormat | null): Promise<DecodeResult> {
  if (format === "tiff") {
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
    if (format === "heif") {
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
    throw new UnsupportedFormatError(
      `Cannot decode "${file.name}" (.${fileExtension(file.name)}): the file is damaged or of an unsupported kind`,
      "undecodable"
    )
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
  // The plain 8-bit path: the enhanced file is sRGB with no orientation, so the display path adds nothing here.
  const decoded = await decodeEightBit(new File([blob], "enhanced.tiff", { type: "image/tiff" }), "tiff")
  return decoded.bitmap
}

/**
 * The half-size linear decode used as an interim editable source while the AHD decode runs (lazy, like
 * `decodeRawFull`).
 * @param file - The RAW file.
 * @param maxDim - Longest side of the result.
 * @param opts - Abort signal and priority.
 * @returns The linear image and the sensor size, or null for a linear DNG or a Foveon file: with every colour
 * at every pixel there is no demosaic to save, so the full decode is as fast.
 */
export async function decodeRawInterim(
  file: File,
  maxDim: number,
  opts?: DecodeOptions
): Promise<{ linear: LinearImage; fullWidth: number; fullHeight: number } | null> {
  if (rawDecodeFailed(opts?.photoId)) throw new Error("RAW decode already failed this session")
  const extension = fileExtension(file.name)
  if (extension === "x3f" || (extension === "dng" && isLinearDng(await file.arrayBuffer()))) return null
  const { decodeRawHalfLinear } = await import("./raw-decoder.service")
  try {
    return await decodeRawHalfLinear(file, maxDim, opts)
  } catch (err) {
    if ((err as Error)?.name !== "AbortError" && !opts?.signal?.aborted) markRawDecodeFailed(opts?.photoId)
    throw err
  }
}
