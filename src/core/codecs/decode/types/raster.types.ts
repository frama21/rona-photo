import type { ColorTransform, DisplayImage } from "@/core/color/types"

/** The formats that can hold more than 8 bits (or that only RONA's WASM decoders read). */
export type RasterFormat = "tiff" | "heif" | "jxl" | "jp2"

/** A decoder's pixels as it gave them, before orientation and colour conversion. */
export interface Raster {
  /** Stored size, before `orientation`. */
  width: number
  height: number
  /** Significant bits per sample of the file. */
  bits: number
  /** 1 grey, 2 grey and alpha, 3 RGB, 4 or more RGB and extras; only the colour channels are read. */
  channels: number
  data: Uint8Array | Uint16Array | Float32Array
  /** Samples from one row to the next. */
  stride: number
  /** The sample value that means 1 (1 for float data). */
  max: number
  /**
   * The last channel (the 2nd of grey, the 4th of colour) is alpha: `straight`, or `premultiplied` into the colour
   * samples. Absent: no alpha.
   */
  alpha?: "straight" | "premultiplied"
  /** Whether 0 means white. */
  inverted?: boolean
  /** EXIF orientation 1 to 8 still to be applied. */
  orientation: number
  /** To sRGB: null when the values already are sRGB, undefined when the file's colour space is not understood. */
  color: ColorTransform | null | undefined
}

/** A raster read as sRGB-encoded RGB, one row at a time, in display orientation. */
export interface RasterReader {
  width: number
  height: number
  /** Fills `out` (`width * 3` values, 0..1) with display row `y`. */
  row(y: number, out: Float32Array, alpha?: Float32Array): void
}

/** A high-precision decode of one file, at the size asked for. */
export interface DisplayDecode {
  image: DisplayImage
  /** Its 8-bit rendering, RGBA. */
  rgba: Uint8ClampedArray<ArrayBuffer>
  bits: number
  /** False when the colour space was not understood and the values were taken as sRGB. */
  knownColor: boolean
  fullWidth: number
  fullHeight: number
}
