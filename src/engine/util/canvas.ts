/**
 * The one canvas factory: OffscreenCanvas wherever it exists (workers, modern main threads), otherwise a detached
 * <canvas> for main-thread-only browsers. `globalThis.document` (not the bare global) keeps engine code worker-safe.
 */
export function makeCanvas(width: number, height: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height)
  const canvas = globalThis.document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}
