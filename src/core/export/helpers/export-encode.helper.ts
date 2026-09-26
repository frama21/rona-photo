import type { ComposeExportInput } from "../types/export.types"
import { clamp } from "@/core/helpers"
import type { ExportSettings } from "@/shared/entities/preset"
import { applyOutputResolution } from "@/core/codecs/encode/helpers/resolution.helper"
import type { AnyCanvas } from "@/core/export/types/export-encode.types"

/**
 * Encodes a rendered canvas as JPEG, PNG or 8-bit TIFF.
 * @param canvas - The rendered photo.
 * @param settings - Format and quality.
 * @param tiffTags - Baseline TIFF tags to write (TIFF only).
 * @returns The encoded file.
 */
export async function encodeCanvas(
  canvas: AnyCanvas,
  settings: ExportSettings,
  tiffTags: Record<string, Array<string | number>> = {}
): Promise<Blob> {
  const ppi = clamp(Math.round(settings.ppi), 72, 600)

  if (settings.format === "tiff") {
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("2D context unavailable for TIFF encode")
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const UTIF = await import("utif")
    const encoded = UTIF.encodeImage(new Uint8Array(imageData.data.buffer), canvas.width, canvas.height, {
      t282: [ppi],
      t283: [ppi],
      t296: [2],
      t305: ["LUMEN"],
      ...tiffTags
    })
    return new Blob([encoded], { type: "image/tiff" })
  }

  const blob = await canvas.convertToBlob({
    type: settings.format === "jpeg" ? "image/jpeg" : "image/png",
    quality: settings.format === "jpeg" ? clamp(settings.quality, 1, 100) / 100 : undefined
  })
  return applyOutputResolution(blob, ppi)
}

/**
 * Hand-encodes a float RGBA buffer as 16-bit PNG or TIFF.
 * @param float - The float RGBA pixels.
 * @param settings - Format and resolution.
 * @param tiffTags - Baseline TIFF tags to write (TIFF only).
 * @returns The encoded file.
 */
export async function encodeHighBitDepth(
  float: { data: Float32Array; width: number; height: number },
  settings: ExportSettings,
  tiffTags: Record<string, Array<string | number>> = {}
): Promise<Blob> {
  const ppi = clamp(Math.round(settings.ppi), 72, 600)
  const { data, width, height } = float
  if (settings.format === "tiff") {
    const { encodeTiff16 } = await import("@/core/codecs/encode/helpers/tiff16.helper")
    return encodeTiff16(data, width, height, ppi, tiffTags)
  }
  const { encodePng16 } = await import("@/core/codecs/encode/services/png16.service")
  return encodePng16(data, width, height, ppi)
}

/**
 * Splices metadata + the ICC profile into the finished JPEG/PNG. TIFF passes
 * through untouched (baseline IFD tags handle its metadata; it stays sRGB). JPEG
 * prefers a lossless copy of an original JPEG's Exif; failing that (RAW/PNG
 * source) it synthesises one. PNG always gets a synthesised `eXIf` chunk. A
 * wide-gamut JPEG/PNG then gets an APP2/iCCP ICC profile matching the pixels
 * color-convert.ts wrote.
 * @param blob - The encoded file.
 * @param input - The photo's metadata and export settings.
 * @param target - The output size.
 * @returns The file with metadata and ICC profile.
 */
export async function embedMetadata(
  blob: Blob,
  input: ComposeExportInput,
  target: { width: number; height: number }
): Promise<Blob> {
  const { settings } = input
  let out = blob

  // 1) EXIF
  if (settings.format === "jpeg") {
    if (input.originalForExif) {
      const { copyExifIntoJpeg } = await import("@/core/codecs/exif/helpers/jpeg-exif.helper")
      out = await copyExifIntoJpeg(input.originalForExif, out)
    } else if (input.exifSource) {
      const { buildExifBlock, exifApp1Segment } = await import("@/core/codecs/exif/helpers/exif-writer.helper")
      const tiff = buildExifBlock({ ...input.exifSource, width: target.width, height: target.height })
      const app1 = tiff && exifApp1Segment(tiff)
      if (app1) {
        const { injectJpegExifSegment } = await import("@/core/codecs/exif/helpers/jpeg-exif.helper")
        out = new Blob([injectJpegExifSegment(new Uint8Array(await out.arrayBuffer()), app1) as BufferSource], {
          type: "image/jpeg"
        })
      }
    }
  } else if (settings.format === "png" && input.exifSource) {
    const { buildExifBlock, injectPngExif } = await import("@/core/codecs/exif/helpers/exif-writer.helper")
    const tiff = buildExifBlock({ ...input.exifSource, width: target.width, height: target.height })
    if (tiff) {
      out = new Blob([injectPngExif(new Uint8Array(await out.arrayBuffer()), tiff) as BufferSource], {
        type: "image/png"
      })
    }
  }

  // 2) ICC profile (wide-gamut JPEG/PNG only; the pixels were already converted)
  if (settings.colorSpace !== "srgb" && (settings.format === "jpeg" || settings.format === "png")) {
    const { iccProfileFor } = await import("@/core/codecs/encode/services/icc-profiles.service")
    const profile = iccProfileFor(settings.colorSpace)
    if (profile) {
      const bytes = new Uint8Array(await out.arrayBuffer())
      if (settings.format === "jpeg") {
        const { injectJpegIcc } = await import("@/core/codecs/encode/helpers/icc-embed.helper")
        out = new Blob([injectJpegIcc(bytes, profile) as BufferSource], { type: "image/jpeg" })
      } else {
        const { injectPngIcc } = await import("@/core/codecs/encode/helpers/icc-embed.helper")
        out = new Blob([(await injectPngIcc(bytes, profile)) as BufferSource], { type: "image/png" })
      }
    }
  }

  return out
}
