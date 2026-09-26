import type { ByteSink, EncodeMeta, StreamingEncoder } from "@/core/codecs/encode/types/streaming-encoder.types"
import { buildTiffHeader, packRgb } from "@/core/codecs/encode/helpers/tiff-writer.helper"

/**
 * A row-streaming baseline TIFF writer: uncompressed RGB (8- or 16-bit), one strip per band, header and IFD first.
 * @param sink - Where the bytes go.
 * @param rowsPerStrip - Rows per strip; `writeRows` may pass any row count, strips only fix the offsets table.
 * @returns The encoder.
 */
export function createTiffEncoder(sink: ByteSink, rowsPerStrip: number): StreamingEncoder {
  let meta: EncodeMeta | null = null
  let written = 0
  return {
    async begin(m) {
      meta = m
      written = 0
      await sink.write(buildTiffHeader(m, rowsPerStrip))
    },
    async writeRows(rows, rowCount) {
      if (!meta) throw new Error("tiff: begin first")
      await sink.write(packRgb(rows, rowCount * meta.width, meta.bitDepth))
      written += rowCount
    },
    async finish() {
      if (!meta || written !== meta.height) throw new Error(`tiff: ${written} of ${meta?.height} rows written`)
      return sink.close()
    },
    abort: () => sink.abort()
  }
}
