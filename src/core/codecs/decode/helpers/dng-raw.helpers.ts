/** Finds a DNG's main raw image and reads how it is stored. */

import {
  DNG_COMPRESSION,
  DNG_LINEAR_RAW,
  DNG_RAW_PHOTOMETRIC,
  DNG_TAG,
  MAX_DNG_PIXELS,
  MAX_DNG_RAW_BYTES
} from "@/core/codecs/decode/constants"
import type { DngImage, TiffFile, TiffIfd } from "@/core/codecs/decode/types"
import { parseTiff, tagValues } from "./dng-tiff.helpers"

/**
 * The main raw image of a DNG: the largest full-resolution CFA or linear image.
 * @param file - The parsed file.
 * @returns Its IFD, or undefined for a file that is not a DNG or has none.
 */
export function findRawIfd(file: TiffFile): TiffIfd | undefined {
  if (!file.ifds[0]?.entries.has(DNG_TAG.dngVersion)) return undefined
  let best: TiffIfd | undefined
  let bestArea = -1
  for (const ifd of file.ifds) {
    const [subfile = 0] = tagValues(file, ifd, DNG_TAG.newSubfileType) ?? []
    const [photometric = 0] = tagValues(file, ifd, DNG_TAG.photometric) ?? []
    const [width = 0] = tagValues(file, ifd, DNG_TAG.width) ?? []
    const [height = 0] = tagValues(file, ifd, DNG_TAG.height) ?? []
    if (subfile === 0 && DNG_RAW_PHOTOMETRIC.includes(photometric) && width * height > bestArea) {
      best = ifd
      bestArea = width * height
    }
  }
  return best
}

/**
 * A cheap look at whether LibRaw needs the file expanded first. Only the IFDs are read.
 * @param buffer - The file's bytes.
 * @returns True for a DNG whose raw image is JPEG XL or VC-5.
 */
export function needsExpansion(buffer: ArrayBuffer): boolean {
  try {
    const file = parseTiff(buffer)
    const ifd = findRawIfd(file)
    const compression = ifd && tagValues(file, ifd, DNG_TAG.compression)?.[0]
    return compression === DNG_COMPRESSION.jpegXl || compression === DNG_COMPRESSION.vc5
  } catch {
    return false
  }
}

/**
 * Whether a DNG's raw image already has every colour at every pixel. LibRaw's half-size mode only skips a demosaic, so
 * it saves nothing on such a file.
 * @param buffer - The file's bytes.
 * @returns True for a linear (demosaiced) DNG.
 */
export function isLinearDng(buffer: ArrayBuffer): boolean {
  try {
    const file = parseTiff(buffer)
    const ifd = findRawIfd(file)
    return !!ifd && tagValues(file, ifd, DNG_TAG.photometric)?.[0] === DNG_LINEAR_RAW
  } catch {
    return false
  }
}

/**
 * Reads the raw image's layout and checks that it is consistent and within limits.
 * @param file - The parsed file.
 * @param ifd - The raw image's IFD.
 * @returns The layout.
 */
export function readDngImage(file: TiffFile, ifd: TiffIfd): DngImage {
  /**
   * A tag's values.
   * @param tag - The tag number.
   * @returns The values, or undefined.
   */
  function all(tag: number) {
    return tagValues(file, ifd, tag)
  }
  /**
   * A tag's first value.
   * @param tag - The tag number.
   * @param fallback - The value of an absent tag.
   * @returns The value.
   */
  function first(tag: number, fallback = 0) {
    return all(tag)?.[0] ?? fallback
  }
  /**
   * Rejects the file.
   * @param what - What is wrong.
   */
  function fail(what: string): never {
    throw new Error(`Unsupported or damaged DNG: bad ${what}`)
  }
  const width = first(DNG_TAG.width)
  const height = first(DNG_TAG.height)
  if (!width || !height || width * height > MAX_DNG_PIXELS) fail("image size")
  const samples = first(DNG_TAG.samplesPerPixel, 1)
  if (samples !== 1 && samples !== 3) fail("number of samples")
  const format = first(DNG_TAG.sampleFormat, 1)
  if (format !== 1 && format !== 3) fail("sample format")
  const float = format === 3
  const bitsPerSample = first(DNG_TAG.bitsPerSample)
  if (float ? ![16, 32].includes(bitsPerSample) : bitsPerSample < 1 || bitsPerSample > 16) fail("bits per sample")
  if (samples > 1 && first(DNG_TAG.planarConfiguration, 1) !== 1) fail("planar layout")
  if (width * height * samples * (bitsPerSample > 16 ? 4 : 2) > MAX_DNG_RAW_BYTES)
    throw new Error("This DNG's raw image is too large to open")

  const tiled = ifd.entries.has(DNG_TAG.tileOffsets)
  const blockWidth = tiled ? first(DNG_TAG.tileWidth) : width
  const blockHeight = tiled ? first(DNG_TAG.tileLength) : Math.min(first(DNG_TAG.rowsPerStrip, height), height)
  if (!blockWidth || !blockHeight || blockWidth * blockHeight > MAX_DNG_PIXELS) fail("tile or strip size")
  const offsets = all(tiled ? DNG_TAG.tileOffsets : DNG_TAG.stripOffsets) ?? []
  const lengths = all(tiled ? DNG_TAG.tileByteCounts : DNG_TAG.stripByteCounts) ?? []
  const count = Math.ceil(width / blockWidth) * Math.ceil(height / blockHeight)
  if (offsets.length !== count || lengths.length !== count) fail("number of blocks")
  const blocks = offsets.map((offset, i) => ({ offset, length: lengths[i] }))
  if (blocks.some(b => !b.length || b.offset + b.length > file.view.byteLength)) fail("block position")

  const rowInterleave = first(DNG_TAG.rowInterleaveFactor, 1)
  const columnInterleave = first(DNG_TAG.columnInterleaveFactor, 1)
  if (!rowInterleave || rowInterleave > height || !columnInterleave || columnInterleave > width) fail("interleave")

  return {
    width,
    height,
    samples,
    bitsPerSample,
    float,
    compression: first(DNG_TAG.compression, 1),
    blockWidth,
    blockHeight,
    tiled,
    blocks,
    rowInterleave,
    columnInterleave,
    cfaPattern: all(DNG_TAG.cfaPattern) ?? [],
    whiteLevel: all(DNG_TAG.whiteLevel)?.[0]
  }
}
