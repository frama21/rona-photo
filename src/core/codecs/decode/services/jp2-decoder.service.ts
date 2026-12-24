/** JPEG 2000 (JP2 file or raw codestream) through hayro-jpeg2000 (`vendor/jp2`). */

import { MAX_RASTER_PIXELS } from "@/core/codecs/decode/constants"
import type { Raster } from "@/core/codecs/decode/types"
import { cmykToRgbInPlace, iccCmykTransform, iccColorTransform, plainCmyk } from "@/core/color/helpers"
import { createRonaJp2 } from "../vendor/jp2"

/**
 * Decodes a JPEG 2000. With `maxDim`, the wavelet levels not needed for that size are skipped.
 * @param bytes - The file's bytes.
 * @param maxDim - Longest side the caller needs (omit for full size).
 * @returns The raster and the full size. CMYK comes out as sRGB, through its embedded profile when that is understood.
 */
export async function jp2Raster(
  bytes: Uint8Array,
  maxDim?: number
): Promise<{ raster: Raster; fullWidth: number; fullHeight: number }> {
  const jp2 = await createRonaJp2()
  const info = jp2.info(bytes)
  const long = Math.max(info.width, info.height)
  let reduce = 0
  while (maxDim && reduce + 1 < info.resolutions && long >> (reduce + 1) >= maxDim) reduce++
  const image = jp2.decode(bytes, { reduce, maxPixels: MAX_RASTER_PIXELS })
  const max = 2 ** image.bitsPerSample - 1
  const cmyk = image.colorSpace === "cmyk"
  if (cmyk && image.components !== 4) throw new Error("jp2: CMYK without four components is not supported")
  const profile = image.iccProfile
  const data = cmyk
    ? cmykToRgbInPlace(image.data, max, (profile && iccCmykTransform(profile)) || plainCmyk)
    : image.data
  const channels = cmyk ? 3 : image.components
  return {
    fullWidth: info.width,
    fullHeight: info.height,
    raster: {
      width: image.width,
      height: image.height,
      bits: image.bitsPerSample,
      channels,
      data,
      stride: image.width * channels,
      max,
      orientation: 1,
      // Converted CMYK is sRGB already.
      color: profile && !cmyk ? iccColorTransform(profile) : null,
      ...(image.hasAlpha ? { alpha: "straight" as const } : {})
    }
  }
}
