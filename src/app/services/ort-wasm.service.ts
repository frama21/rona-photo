/** The hashed addresses of ONNX Runtime's WASM: their own chunk, fetched when AI is first used. */
import ortMjsUrl from "onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs?url"
import ortWasmUrl from "onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url"

/**
 * Where ONNX Runtime's loader and binary are.
 * @returns Both addresses.
 */
export const ortWasmUrls = (): { mjs: string; wasm: string } => ({ mjs: ortMjsUrl, wasm: ortWasmUrl })
