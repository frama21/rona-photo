/**
 * WebGPU capability detection. `detectWebGPU` actually requests an adapter (a
 * `navigator.gpu` object can exist while no adapter is available, e.g. blocklisted
 * GPUs), and caches the result so repeated renderer creation is cheap.
 */

/**
 * Cheap synchronous check — the API surface exists. Not proof of an adapter.
 * @returns True when `navigator.gpu` exists.
 */
export function hasWebGPUApi(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator && !!navigator.gpu
}

let cached: Promise<boolean> | null = null

/**
 * True when a usable WebGPU adapter can be acquired. Cached after first call.
 * @returns True when an adapter is available.
 */
export function detectWebGPU(): Promise<boolean> {
  if (!cached) {
    cached = (async () => {
      if (!hasWebGPUApi()) return false
      try {
        const adapter = await navigator.gpu.requestAdapter()
        return adapter !== null
      } catch {
        return false
      }
    })()
  }
  return cached
}
