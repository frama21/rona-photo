/**
 * Export worker entry (TDD §9.3). Runs `composeExport` off the main thread so a
 * large batch export never freezes the UI. It owns nothing but the compute
 * core — all I/O is done by the client and marshaled in.
 */
/// <reference lib="webworker" />
import {
  composeExport,
  disposeComposeRenderer,
  type ComposeExportInput
} from "../export/services/export-render.service"

type Incoming =
  { type: "probe"; id: number } | { type: "compose"; id: number; input: ComposeExportInput } | { type: "dispose" }

const ctx = self as unknown as DedicatedWorkerGlobalScope

/**
 * Probes whether this worker can render at all: WebGPU, WebGL2 on an OffscreenCanvas,
 * or (last resort) the CPU path, which only needs a 2D OffscreenCanvas.
 * @returns True when some backend works in this worker.
 */
function workerCanRender(): boolean {
  if (typeof OffscreenCanvas === "undefined") return false
  if ("gpu" in navigator && navigator.gpu) return true
  try {
    return (
      new OffscreenCanvas(1, 1).getContext("webgl2") !== null ||
      new OffscreenCanvas(1, 1).getContext("2d") !== null
    )
  } catch {
    return false
  }
}

ctx.onmessage = async (e: MessageEvent<Incoming>) => {
  const msg = e.data
  if (msg.type === "probe") {
    ctx.postMessage({ type: "probe", id: msg.id, canRender: workerCanRender() })
    return
  }
  if (msg.type === "dispose") {
    disposeComposeRenderer()
    return
  }
  if (msg.type === "compose") {
    try {
      const blob = await composeExport(msg.input)
      ctx.postMessage({ type: "result", id: msg.id, blob })
    } catch (err) {
      ctx.postMessage({
        type: "result",
        id: msg.id,
        error: err instanceof Error ? err.message : String(err)
      })
    } finally {
      // Release GPU targets and textures between photos: peak memory must not carry over (ADR-0026).
      disposeComposeRenderer()
    }
  }
}
