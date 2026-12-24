import type { LinearImage, RawColor } from "@/core/color/types"
import type { ExifData } from "@/core/entities/image-record"

export interface RawDecodeResult {
  bitmap: ImageBitmap
  /** Full sensor output dimensions (may exceed the bitmap for preview decodes). */
  fullWidth: number
  fullHeight: number
  exif: ExifData
  /** True when the bitmap came from the embedded JPEG preview, not a demosaic. */
  fromEmbeddedPreview: boolean
  /** PV2: the linear camera image; `bitmap` is its as-shot display rendering. */
  linear?: LinearImage
  /** PV2: the file's camera colour (as-shot white, matrix, baseline), also when `linear` is absent. */
  rawColor?: RawColor
}

/** RONA's LibRaw build (libraw-wasm with a strip-streaming wrapper, scripts/build-libraw-wasm.sh). */
export type LibRawModule = typeof import("@/core/codecs/decode/vendor/libraw/index.js")

export type LibRawInstance = InstanceType<LibRawModule["default"]>

/** LibRaw's packed 16-bit output, copied out of the decoder. */
export interface RawPixels {
  data: Uint16Array
  width: number
  height: number
  colors: number
}

/** A file left open after a photo's half-size decode, for its full decode. */
export interface ParkedRaw {
  photoId: string
  raw: LibRawInstance
  /** The file's metadata, read before any processing. */
  meta: Record<string, unknown> | undefined
  /** Closes the file when no full decode comes. */
  timer: ReturnType<typeof setTimeout>
}
