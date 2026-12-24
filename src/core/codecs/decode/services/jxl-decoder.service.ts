/** JPEG XL through RONA's own decoder (jxl-rs, `vendor/jxl`). */

import { MAX_RASTER_PIXELS } from "@/core/codecs/decode/constants"
import type { Raster } from "@/core/codecs/decode/types"
import { iccColorTransform, namedColorTransform } from "@/core/color/helpers"
import { createRonaJxl, type JxlImage } from "../vendor/jxl"

/**
 * The colour space of a decoded image: its named encoding, else its ICC profile.
 * @param image - What the decoder gave.
 * @returns The transform, or undefined when not understood.
 */
export function jxlColor({
  colorEncoding,
  iccProfile
}: Pick<JxlImage, "colorEncoding" | "iccProfile">): Raster["color"] {
  if (colorEncoding?.transfer === "pq" || colorEncoding?.transfer === "hlg") return undefined
  if (colorEncoding) {
    const primaries = colorEncoding.name === "grey" ? "srgb" : colorEncoding.primaries
    const named = namedColorTransform(
      primaries === "bt2100" ? "bt2020" : primaries,
      colorEncoding.transfer,
      colorEncoding.gamma
    )
    if (named !== undefined) return named
  }
  if (iccProfile) return iccColorTransform(iccProfile)
  return colorEncoding ? undefined : null
}

/**
 * Decodes a JPEG XL (bare codestream or container) with its orientation applied. Integer files keep their own sample
 * range.
 * @param bytes - The file's bytes.
 * @returns The raster.
 */
export async function jxlRaster(bytes: Uint8Array): Promise<Raster> {
  const jxl = await createRonaJxl()
  try {
    const info = jxl.info(bytes, MAX_RASTER_PIXELS)
    const image = jxl.decode(bytes, {
      format: "u16",
      channels: info.hasAlpha ? 4 : info.channels,
      applyOrientation: true,
      maxPixels: MAX_RASTER_PIXELS
    })
    return {
      width: image.width,
      height: image.height,
      bits: image.floatSamples ? 16 : image.bitsPerSample,
      channels: image.channels,
      data: image.data,
      stride: image.width * image.channels,
      max: image.floatSamples ? 65535 : 2 ** image.bitsPerSample - 1,
      orientation: 1,
      color: jxlColor(image),
      ...(info.hasAlpha ? { alpha: info.alphaPremultiplied ? "premultiplied" : "straight" } : {})
    }
  } finally {
    jxl.dispose()
  }
}
