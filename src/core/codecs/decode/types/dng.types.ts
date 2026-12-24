/** The parts of a DNG the expander reads. */

export interface TiffEntry {
  type: number
  count: number
  /** Where its 12-byte record starts. */
  record: number
  /** Where its values start. */
  at: number
}

export interface TiffIfd {
  entries: Map<number, TiffEntry>
  /** Where the 4-byte offset that leads to this IFD is stored. */
  pointer: number
  /** The offset of the next IFD in its chain, 0 for none. */
  next: number
}

export interface TiffFile {
  view: DataView
  little: boolean
  ifds: TiffIfd[]
}

/** The raw image as its IFD describes it. */
export interface DngImage {
  width: number
  height: number
  samples: number
  bitsPerSample: number
  float: boolean
  compression: number
  /** Tile size, or the image width and the rows per strip. */
  blockWidth: number
  blockHeight: number
  tiled: boolean
  /** The compressed tiles or strips, row by row. */
  blocks: { offset: number; length: number }[]
  rowInterleave: number
  columnInterleave: number
  /** 2x2 colour filter layout (0 red, 1 green, 2 blue); empty when absent. */
  cfaPattern: number[]
  /** The stated white level; undefined when the file leaves it to the bit depth. */
  whiteLevel?: number
}

/** Decoded samples of one tile or strip. */
export interface DngDecodedBlock {
  /** Half floats come as their bit patterns in a Uint16Array. */
  data: Uint8Array | Uint16Array | Float32Array
  width: number
  height: number
}

export type DngBlockDecoder = (bytes: Uint8Array, width: number, height: number) => Promise<DngDecodedBlock>

/** Gets the decoder for a raw image's compression. */
export type DngDecoderLoader = (image: DngImage) => Promise<DngBlockDecoder>

/** A tag the expander writes itself: number, TIFF type (3 short, 4 long) and values. */
export type DngNewTag = [tag: number, type: 3 | 4, values: number[]]
