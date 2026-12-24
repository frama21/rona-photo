/** A one-page uncompressed TIFF with one strip, for the high-precision decode tests. */

export interface TiffSpec {
  width: number
  height: number
  /** Sample values in file order. */
  samples: number[]
  bits?: 8 | 16 | 32
  float?: boolean
  channels?: number
  bigEndian?: boolean
  icc?: Uint8Array
  /** Extra or replacement tags of one LONG value each. */
  tags?: Record<number, number>
}

/**
 * Builds the file.
 * @param spec - What it holds.
 * @returns Its bytes.
 */
export function tiffFile(spec: TiffSpec): ArrayBuffer {
  const { width, height, samples, bits = 16, float, channels = 3, bigEndian, icc, tags = {} } = spec
  const le = !bigEndian
  const out = new Uint8Array(1024 + samples.length * 4 + (icc?.length ?? 0))
  const view = new DataView(out.buffer)
  out.set(le ? [0x49, 0x49] : [0x4d, 0x4d])
  view.setUint16(2, 42, le)
  const strip = 8
  samples.forEach((v, i) => {
    if (bits === 8) view.setUint8(strip + i, v)
    else if (bits === 16) view.setUint16(strip + i * 2, v, le)
    else view.setFloat32(strip + i * 4, v, le)
  })
  const length = (samples.length * bits) / 8
  const bitsAt = strip + length + (length % 2)
  for (let c = 0; c < channels; c++) view.setUint16(bitsAt + c * 2, bits, le)
  const iccAt = bitsAt + channels * 2
  if (icc) out.set(icc, iccAt)
  const entries = new Map<number, [type: number, count: number, value: number]>([
    [256, [4, 1, width]],
    [257, [4, 1, height]],
    [258, channels > 1 ? [3, channels, bitsAt] : [3, 1, bits]],
    [259, [3, 1, 1]],
    [262, [3, 1, channels > 2 ? 2 : 1]],
    [273, [4, 1, strip]],
    [277, [3, 1, channels]],
    [278, [4, 1, height]],
    [279, [4, 1, length]],
    ...(float ? [[339, [3, 1, 3]] as [number, [number, number, number]]] : []),
    ...(icc ? [[34675, [7, icc.length, iccAt]] as [number, [number, number, number]]] : [])
  ])
  for (const [tag, value] of Object.entries(tags)) entries.set(Number(tag), [4, 1, value])
  const ifd = iccAt + (icc?.length ?? 0) + ((icc?.length ?? 0) % 2)
  view.setUint32(4, ifd, le)
  view.setUint16(ifd, entries.size, le)
  let at = ifd + 2
  for (const [tag, [type, count, value]] of [...entries].sort((a, b) => a[0] - b[0])) {
    view.setUint16(at, tag, le)
    view.setUint16(at + 2, type, le)
    view.setUint32(at + 4, count, le)
    // Two shorts fit in the value field, so they sit there instead of behind an offset.
    if (tag === 258 && count === 2) for (let c = 0; c < 2; c++) view.setUint16(at + 8 + c * 2, bits, le)
    else if (type === 3 && count === 1) view.setUint16(at + 8, value, le)
    else view.setUint32(at + 8, value, le)
    at += 12
  }
  return out.buffer.slice(0, at + 4)
}
