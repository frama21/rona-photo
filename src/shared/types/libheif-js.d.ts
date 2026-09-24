declare module "libheif-js/libheif-wasm/libheif-bundle.mjs" {
  /** Emscripten factory with the WASM inlined; the API is typed where it's used (heic-decoder.ts). */
  const factory: (options?: object) => unknown
  export default factory
}
