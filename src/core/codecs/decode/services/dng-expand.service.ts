/** Turns a DNG whose image data LibRaw cannot decode (JPEG XL, VC-5) into an uncompressed one LibRaw reads. */

import { DNG_COMPRESSION } from "@/core/codecs/decode/constants"
import {
  buildExpanded,
  deinterleave,
  findRawIfd,
  needsExpansion,
  parseTiff,
  placeBlock,
  readDngImage
} from "@/core/codecs/decode/helpers"
import type { DngDecoderLoader } from "@/core/codecs/decode/types"

/**
 * RONA's VC-5 decoder for a Bayer image (GoPro).
 * @param image - The image layout.
 * @returns The decoder of one tile.
 */
const loadVc5: DngDecoderLoader = async image => {
  const pattern = image.cfaPattern.join("")
  if (image.samples !== 1 || image.float || (pattern !== "0112" && pattern !== "1201"))
    throw new Error("Unsupported DNG: VC-5 data needs an RGGB or GBRG colour filter pattern")
  const { createRonaVc5 } = await import("@/core/codecs/decode/vendor/vc5")
  const vc5 = await createRonaVc5()
  const bitsPerSample = (image.whiteLevel ?? 16383) > 4095 ? 14 : 12
  return async (bytes, width, height) =>
    vc5.decode(bytes, { cfa: pattern === "0112" ? "rggb" : "gbrg", bitsPerSample, maxPixels: width * height })
}

/**
 * Loads RONA's JPEG XL decoder.
 * @param image - The image layout.
 * @returns The decoder of one tile or strip.
 */
const loadJxl: DngDecoderLoader = async image => {
  const { createRonaJxl } = await import("@/core/codecs/decode/vendor/jxl")
  const jxl = await createRonaJxl()
  return async (bytes, width, height) => {
    const maxPixels = width * height
    const info = jxl.info(bytes, maxPixels)
    if (info.channels !== image.samples || info.floatSamples !== image.float)
      throw new Error("Damaged DNG: the JPEG XL data does not match the image's tags")
    // Stored orientation and native values: LibRaw applies the DNG tags.
    return jxl.decode(bytes, {
      format: !image.float ? "u16" : image.bitsPerSample > 16 ? "f32" : "f16",
      channels: image.samples === 1 ? 1 : 3,
      applyOrientation: false,
      maxPixels
    })
  }
}

/**
 * Loads the decoder for the raw image's compression.
 * @param image - The image layout.
 * @returns The decoder.
 */
const loadDecoder: DngDecoderLoader = image =>
  image.compression === DNG_COMPRESSION.vc5 ? loadVc5(image) : loadJxl(image)

/**
 * Expands the DNG's raw image. Every other byte of the file stays as it was.
 * @param buffer - The DNG file's bytes.
 * @param load - Gets the block decoder; the vendored ones by default.
 * @returns The same DNG with uncompressed image data, or the input itself when it needs no expanding.
 */
export async function expandDng(buffer: ArrayBuffer, load: DngDecoderLoader = loadDecoder): Promise<ArrayBuffer> {
  if (!needsExpansion(buffer)) return buffer
  const file = parseTiff(buffer)
  const ifd = findRawIfd(file)!
  const image = readDngImage(file, ifd)
  const decode = await load(image)
  const { buffer: out, pixels } = buildExpanded(file, ifd, image)
  const interleaved = image.rowInterleave > 1 || image.columnInterleave > 1
  const stored = interleaved ? new (pixels.constructor as Uint16ArrayConstructor)(pixels.length) : pixels
  for (const [index, { offset, length }] of image.blocks.entries()) {
    const bytes = new Uint8Array(buffer, offset, length)
    // Strips end with the image; tiles are padded to their full size.
    const height = image.tiled
      ? image.blockHeight
      : Math.min(image.blockHeight, image.height - index * image.blockHeight)
    placeBlock(stored, image, index, await decode(bytes, image.blockWidth, height))
  }
  if (interleaved) deinterleave(stored, pixels, image)
  if (!file.little) {
    const raw = new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength)
    const step = pixels.BYTES_PER_ELEMENT
    for (let i = 0; i < raw.length; i += step) raw.subarray(i, i + step).reverse()
  }
  return out
}
