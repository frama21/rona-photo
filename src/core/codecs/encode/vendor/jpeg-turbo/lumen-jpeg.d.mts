/** The Emscripten module built by scripts/build-jpeg-wasm.sh (libjpeg-turbo + scripts/jpeg-wasm/lumen_jpeg.c). */
export interface LumenJpegModule {
  HEAPU8: Uint8Array
  _enc_alloc(n: number): number
  _enc_free(ptr: number): void
  _enc_begin(width: number, height: number, quality: number, subsamp: number, ppi: number): number
  _enc_marker(marker: number, ptr: number, len: number): number
  _enc_icc(ptr: number, len: number): number
  _enc_rows(ptr: number, rows: number): number
  _enc_finish(): number
  _enc_abort(): void
  _enc_out_ptr(): number
  _enc_out_len(): number
  _enc_out_reset(): void
}

declare function createLumenJpeg(options?: {
  wasmBinary?: ArrayBuffer | Uint8Array
  locateFile?: (path: string) => string
}): Promise<LumenJpegModule>
export default createLumenJpeg
