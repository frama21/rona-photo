/** Where the AI finds its files. The app sets it once at start (`configureAi`). */
export interface AiConfig {
  /** Another folder to take the `.onnx` models from, ending with a slash; unset, the build's own files. */
  modelsBase?: string
  /** ONNX Runtime's WASM loader and binary, asked for on first use; unset, the runtime looks beside its own script. */
  ortWasm?: () => Promise<{ mjs: string; wasm: string }>
}
