/** Where the AI finds its files. The app sets it once at start (`configureAi`). */
export interface AiConfig {
  /** The folder the `.onnx` models are served from, ending with a slash. */
  modelsBase: string
  /** ONNX Runtime's WASM loader and binary, asked for on first use; unset, the runtime looks beside its own script. */
  ortWasm?: () => Promise<{ mjs: string; wasm: string }>
}
