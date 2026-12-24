import type { DisplayDecode, RasterFormat } from "./raster.types"

/** One job of the codec worker: the file's bytes are transferred in, the result is transferred back. */
export type CodecRequest =
  | {
      /** Turns a DNG whose image data LibRaw cannot decode (JPEG XL, VC-5) into an uncompressed one. */
      type: "expand-dng"
      buffer: ArrayBuffer
    }
  | {
      /** Decodes a TIFF, HEIF, JPEG XL or JPEG 2000 to a half-float display image. */
      type: "decode"
      buffer: ArrayBuffer
      format: RasterFormat
      /** Longest side of the result (omit for full size). */
      maxDim?: number
      /** A TIFF keeps the look it was imported with: orientation and profile are not applied. */
      asStored?: boolean
    }

/** The codec worker's answer to its one job. */
export type CodecReply =
  | { type: "dng"; buffer: ArrayBuffer }
  | { type: "display"; decode: DisplayDecode }
  /** The file has nothing the high-precision path adds: the caller decodes it as before. */
  | { type: "none" }
  | { type: "error"; message: string }

/** A handled job: the reply and the buffers to transfer with it. */
export interface CodecResult {
  reply: CodecReply
  transfer: Transferable[]
}
