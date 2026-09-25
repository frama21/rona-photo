import type { ExifData } from "@/shared/entities/image-record/index"

export interface RawDecodeResult {
  bitmap: ImageBitmap
  /** Full sensor output dimensions (may exceed the bitmap for preview decodes). */
  fullWidth: number
  fullHeight: number
  exif: ExifData
  /** True when the bitmap came from the embedded JPEG preview, not a demosaic. */
  fromEmbeddedPreview: boolean
}

export type LibRawModule = typeof import("libraw-wasm")

export type LibRawInstance = InstanceType<LibRawModule["default"]>
