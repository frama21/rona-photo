/** Builds the expanded file: the original bytes, the uncompressed samples, and a new raw IFD that points at them. */

import { DNG_STORAGE_TAGS, DNG_TAG } from "@/core/codecs/decode/constants"
import type { DngImage, DngNewTag, TiffFile, TiffIfd } from "@/core/codecs/decode/types"

/**
 * Allocates the output and writes everything but the samples. Every byte of the original stays where it was, so no
 * other offset changes; only the pointer to the raw IFD is moved to the new one.
 * @param file - The parsed original.
 * @param ifd - The raw image's IFD.
 * @param image - Its layout.
 * @returns The output and the place for the samples, to be filled in the machine's (little-endian) order.
 */
export function buildExpanded(
  file: TiffFile,
  ifd: TiffIfd,
  image: DngImage
): { buffer: ArrayBuffer; pixels: Uint16Array | Float32Array } {
  const { width, height, samples, float, bitsPerSample } = image
  const { little, view } = file
  const bits = bitsPerSample > 16 ? 32 : 16
  const length = width * height * samples
  const bytes = length * (bits / 8)
  const start = Math.ceil(view.byteLength / 4) * 4

  const tags: DngNewTag[] = [
    [DNG_TAG.bitsPerSample, 3, Array<number>(samples).fill(bits)],
    [DNG_TAG.compression, 3, [1]],
    [DNG_TAG.stripOffsets, 4, [start]],
    [DNG_TAG.rowsPerStrip, 4, [height]],
    [DNG_TAG.stripByteCounts, 4, [bytes]]
  ]
  // Without the tag, the white level follows the bit depth, which changes here.
  if (!float && image.whiteLevel === undefined && bitsPerSample !== bits)
    tags.push([DNG_TAG.whiteLevel, 4, Array<number>(samples).fill(2 ** bitsPerSample - 1)])

  const replaced = new Set([...DNG_STORAGE_TAGS, ...tags.map(t => t[0])])
  const kept = [...ifd.entries].filter(([tag]) => !replaced.has(tag))
  const count = kept.length + tags.length
  const ifdAt = start + bytes
  let extra = ifdAt + 2 + count * 12 + 4
  const size = tags.reduce((sum, [, type, values]) => {
    const n = values.length * (type === 3 ? 2 : 4)
    return n > 4 ? sum + n : sum
  }, extra)

  const buffer = new ArrayBuffer(size)
  const out = new Uint8Array(buffer)
  const original = new Uint8Array(view.buffer)
  out.set(original)
  const write = new DataView(buffer)

  const records = [
    ...kept.map(([tag, entry]) => ({
      tag,
      put: (at: number) => out.set(original.subarray(entry.record, entry.record + 12), at)
    })),
    ...tags.map(([tag, type, values]) => ({
      tag,
      put: (at: number) => {
        const step = type === 3 ? 2 : 4
        write.setUint16(at, tag, little)
        write.setUint16(at + 2, type, little)
        write.setUint32(at + 4, values.length, little)
        let to = at + 8
        if (values.length * step > 4) {
          write.setUint32(to, extra, little)
          to = extra
          extra += values.length * step
        }
        for (const v of values) {
          if (step === 2) write.setUint16(to, v, little)
          else write.setUint32(to, v, little)
          to += step
        }
      }
    }))
  ].sort((a, b) => a.tag - b.tag)

  write.setUint16(ifdAt, count, little)
  records.forEach((r, i) => r.put(ifdAt + 2 + i * 12))
  write.setUint32(ifdAt + 2 + count * 12, ifd.next, little)
  write.setUint32(ifd.pointer, ifdAt, little)

  const pixels = bits === 32 ? new Float32Array(buffer, start, length) : new Uint16Array(buffer, start, length)
  return { buffer, pixels }
}
