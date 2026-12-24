/** A bounds-checked reader of TIFF/DNG IFDs, both byte orders. The input is untrusted. */

import { DNG_TAG, MAX_DNG_ENTRIES, MAX_TIFF_IFDS, TIFF_TYPE_BYTES } from "@/core/codecs/decode/constants"
import type { TiffFile, TiffIfd } from "@/core/codecs/decode/types"

/**
 * Rejects a range that leaves the file.
 * @param view - The file.
 * @param at - Where the range starts.
 * @param length - Its length.
 */
function inside(view: DataView, at: number, length: number): void {
  if (at + length > view.byteLength) throw new Error("Damaged DNG: data lies outside the file")
}

/**
 * Reads one IFD.
 * @param view - The file.
 * @param little - Its byte order.
 * @param pointer - Where the offset of the IFD is stored.
 * @returns The IFD.
 */
function readIfd(view: DataView, little: boolean, pointer: number): TiffIfd {
  const at = view.getUint32(pointer, little)
  inside(view, at, 2)
  const count = view.getUint16(at, little)
  if (count > MAX_DNG_ENTRIES) throw new Error("Damaged DNG: an IFD has too many entries")
  inside(view, at + 2, count * 12 + 4)
  const entries: TiffIfd["entries"] = new Map()
  for (let i = 0; i < count; i++) {
    const record = at + 2 + i * 12
    const type = view.getUint16(record + 2, little)
    const n = view.getUint32(record + 4, little)
    const size = (TIFF_TYPE_BYTES[type] ?? 0) * n
    const values = size > 4 ? view.getUint32(record + 8, little) : record + 8
    inside(view, values, size)
    entries.set(view.getUint16(record, little), { type, count: n, record, at: values })
  }
  return { entries, pointer, next: view.getUint32(at + 2 + count * 12, little) }
}

/**
 * The unsigned integer values of a tag (byte, short, long and IFD types).
 * @param file - The parsed file.
 * @param ifd - The IFD that holds it.
 * @param tag - The tag number.
 * @returns The values, or undefined when the tag is absent or of another type.
 */
export function tagValues(
  file: Pick<TiffFile, "view" | "little">,
  ifd: TiffIfd,
  tag: number
): number[] | undefined {
  const entry = ifd.entries.get(tag)
  if (!entry) return undefined
  const { view, little } = file
  const size = TIFF_TYPE_BYTES[entry.type]
  if (![1, 3, 4, 7, 13].includes(entry.type)) return undefined
  return Array.from({ length: entry.count }, (_, i) => {
    const at = entry.at + i * size
    return size === 1 ? view.getUint8(at) : size === 2 ? view.getUint16(at, little) : view.getUint32(at, little)
  })
}

/**
 * Reads the header and every IFD reachable through the chain and SubIFDs. An IFD is read once.
 * @param buffer - The file's bytes.
 * @returns The parsed file.
 */
export function parseTiff(buffer: ArrayBuffer): TiffFile {
  if (buffer.byteLength < 8) throw new Error("This is not a TIFF file")
  const view = new DataView(buffer)
  const order = view.getUint16(0)
  const little = order === 0x4949
  const magic = view.getUint16(2, little)
  if (magic === 43) throw new Error("BigTIFF DNG files are not supported")
  if ((!little && order !== 0x4d4d) || magic !== 42) throw new Error("This is not a TIFF file")
  const file: TiffFile = { view, little, ifds: [] }
  const seen = new Set<number>([0])
  const queue = [4]
  for (let pointer = queue.shift(); pointer !== undefined; pointer = queue.shift()) {
    const at = view.getUint32(pointer, little)
    if (seen.has(at)) continue
    seen.add(at)
    if (file.ifds.length === MAX_TIFF_IFDS) throw new Error("Damaged DNG: too many IFDs")
    const ifd = readIfd(view, little, pointer)
    file.ifds.push(ifd)
    const sub = ifd.entries.get(DNG_TAG.subIfds)
    if (sub && (sub.type === 4 || sub.type === 13))
      for (let i = 0; i < Math.min(sub.count, MAX_TIFF_IFDS); i++) queue.push(sub.at + i * 4)
    if (ifd.next) queue.push(at + 2 + view.getUint16(at, little) * 12)
  }
  return file
}
