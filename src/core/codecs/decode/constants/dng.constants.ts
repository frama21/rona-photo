/** TIFF and DNG tag numbers and the limits of the DNG expander. */
export const DNG_TAG = {
  newSubfileType: 254,
  width: 256,
  height: 257,
  bitsPerSample: 258,
  compression: 259,
  photometric: 262,
  stripOffsets: 273,
  samplesPerPixel: 277,
  rowsPerStrip: 278,
  stripByteCounts: 279,
  planarConfiguration: 284,
  predictor: 317,
  tileWidth: 322,
  tileLength: 323,
  tileOffsets: 324,
  tileByteCounts: 325,
  subIfds: 330,
  sampleFormat: 339,
  cfaPattern: 33422,
  dngVersion: 50706,
  whiteLevel: 50717,
  rowInterleaveFactor: 50975,
  columnInterleaveFactor: 52547,
  jxlDistance: 52553,
  jxlEffort: 52554,
  jxlDecodeSpeed: 52555
} as const

export const DNG_COMPRESSION = { none: 1, vc5: 9, jpegXl: 52546 } as const

/** The photometric value of a demosaiced (linear) raw image. */
export const DNG_LINEAR_RAW = 34892

/** Colour filter array and demosaiced (linear) raw images. */
export const DNG_RAW_PHOTOMETRIC: readonly number[] = [32803, DNG_LINEAR_RAW]

export const MAX_DNG_ENTRIES = 1024

export const MAX_DNG_PIXELS = 512 * 1024 * 1024

/** Uncompressed raw data above this would not fit in LibRaw's 2 GB WASM heap next to its own image. */
export const MAX_DNG_RAW_BYTES = 1024 * 1024 * 1024

/** Byte size of each TIFF field type, by type number. */
export const TIFF_TYPE_BYTES: readonly number[] = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4]

/** Tags that describe compressed storage; the expanded raw IFD drops them. */
export const DNG_STORAGE_TAGS: readonly number[] = [
  DNG_TAG.stripOffsets,
  DNG_TAG.rowsPerStrip,
  DNG_TAG.stripByteCounts,
  DNG_TAG.predictor,
  DNG_TAG.tileWidth,
  DNG_TAG.tileLength,
  DNG_TAG.tileOffsets,
  DNG_TAG.tileByteCounts,
  DNG_TAG.rowInterleaveFactor,
  DNG_TAG.columnInterleaveFactor,
  DNG_TAG.jxlDistance,
  DNG_TAG.jxlEffort,
  DNG_TAG.jxlDecodeSpeed
]
