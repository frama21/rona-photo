import type { LumenJpegModule } from "@/core/codecs/encode/vendor/jpeg-turbo/lumen-jpeg.mjs"
import type { ByteSink, EncodeMeta, StreamingEncoder } from "@/core/codecs/encode/types/streaming-encoder.types"
import { JPEG_APP1, JPEG_SUBSAMP_420 } from "@/core/codecs/encode/constants/streaming-jpeg.constant"

let modulePromise: Promise<LumenJpegModule> | null = null

/**
 * Loads the libjpeg-turbo WASM encoder once (a lazy chunk, fetched same-origin from the build). The module is
 * reused across photos; its heap only holds one MCU row of output plus the row buffer at a time.
 * @returns The module.
 */
export function loadJpegModule(): Promise<LumenJpegModule> {
  if (!modulePromise)
    modulePromise = import("@/core/codecs/encode/vendor/jpeg-turbo/lumen-jpeg.mjs").then(m => m.default())
  return modulePromise
}

/**
 * A row-streaming JPEG encoder (libjpeg-turbo scanline API in WASM). Quality maps 1:1 onto libjpeg's
 * `jpeg_set_quality`, the same scale the browser's canvas encoder used; chroma is 4:2:0 like the canvas encoder.
 * Exif goes in APP1 and the ICC profile in APP2 (chunked per the ICC spec by libjpeg-turbo).
 * @param sink - Where the bytes go.
 * @param load - Module loader (tests pass one that supplies the wasm bytes).
 * @returns The encoder.
 */
export function createJpegEncoder(
  sink: ByteSink,
  load: () => Promise<LumenJpegModule> = loadJpegModule
): StreamingEncoder {
  let m: LumenJpegModule | null = null
  let rowBuf = 0
  let rowBufBytes = 0
  let width = 0

  /**
   * Throws on a negative wrapper return code.
   * @param code - The return code.
   * @param what - What was attempted.
   */
  const check = (code: number, what: string): void => {
    if (code < 0) throw new Error(`jpeg ${what} failed (${code})`)
  }

  /** Moves the bytes libjpeg produced so far into the sink. */
  const drain = async (): Promise<void> => {
    const len = m!._enc_out_len()
    if (len === 0) return
    const ptr = m!._enc_out_ptr()
    const bytes = m!.HEAPU8.slice(ptr, ptr + len)
    m!._enc_out_reset()
    await sink.write(bytes)
  }

  /**
   * Copies bytes into the WASM heap and runs `fn` on them.
   * @param bytes - The bytes.
   * @param fn - Called with their heap pointer.
   * @returns What `fn` returned.
   */
  const withHeap = (bytes: Uint8Array, fn: (ptr: number) => number): number => {
    const ptr = m!._enc_alloc(bytes.byteLength)
    try {
      m!.HEAPU8.set(bytes, ptr)
      return fn(ptr)
    } finally {
      m!._enc_free(ptr)
    }
  }

  return {
    async begin(meta: EncodeMeta) {
      if (meta.bitDepth !== 8) throw new Error("JPEG is 8-bit only")
      m = await load()
      width = meta.width
      const q = Math.round(Math.min(100, Math.max(1, meta.quality ?? 90)))
      check(m._enc_begin(meta.width, meta.height, q, JPEG_SUBSAMP_420, Math.round(meta.ppi)), "begin")
      // APP1 payload without the FF E1 marker and length (libjpeg writes those).
      const app1 = meta.exifApp1
        ? meta.exifApp1.subarray(4)
        : meta.exifTiff
          ? new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0, ...meta.exifTiff])
          : null
      if (app1 && app1.byteLength + 2 <= 0xffff)
        check(
          withHeap(app1, p => m!._enc_marker(JPEG_APP1, p, app1.byteLength)),
          "exif"
        )
      if (meta.icc)
        check(
          withHeap(meta.icc, p => m!._enc_icc(p, meta.icc!.byteLength)),
          "icc"
        )
      await drain()
    },
    async writeRows(rows, rowCount) {
      if (!m) throw new Error("jpeg: begin first")
      const bytes = rows as Uint8Array
      const need = rowCount * width * 4
      if (need > rowBufBytes) {
        if (rowBuf) m._enc_free(rowBuf)
        rowBuf = m._enc_alloc(need)
        rowBufBytes = need
      }
      m.HEAPU8.set(bytes.subarray(0, need), rowBuf)
      check(m._enc_rows(rowBuf, rowCount), "rows")
      await drain()
    },
    async finish() {
      if (!m) throw new Error("jpeg: begin first")
      check(m._enc_finish(), "finish")
      await drain()
      if (rowBuf) m._enc_free(rowBuf)
      rowBuf = rowBufBytes = 0
      return sink.close()
    },
    async abort() {
      if (m) {
        m._enc_abort()
        m._enc_out_reset()
        if (rowBuf) m._enc_free(rowBuf)
      }
      rowBuf = rowBufBytes = 0
      await sink.abort()
    }
  }
}
