/**
 * Export worker entry (TDD §9.3, ADR-0026). Runs the tiled export pipeline for one photo at a time; the main thread
 * only sends the job and receives progress, phase traces and the finished file (an OPFS- or folder-backed File,
 * never a pixel buffer).
 */
/// <reference lib="webworker" />
import { exportPhoto, ExportJobError } from "../export/services/export-photo.service"
import type { PhotoExportJob } from "../export/types/export-job.types"

type Incoming =
  | { type: "probe"; id: number }
  | { type: "photo"; id: number; job: PhotoExportJob }
  | { type: "cancel"; id: number }

const ctx = self as unknown as DedicatedWorkerGlobalScope
const running = new Map<number, AbortController>()

/**
 * Whether some backend works in this worker: WebGPU, WebGL2 on an OffscreenCanvas, or the CPU path (2D canvas).
 * @returns True when the worker can render.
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
  if (msg.type === "cancel") {
    running.get(msg.id)?.abort()
    return
  }
  const abort = new AbortController()
  running.set(msg.id, abort)
  try {
    const result = await exportPhoto(msg.job, {
      signal: abort.signal,
      onProgress: p => ctx.postMessage({ type: "progress", id: msg.id, ...p }),
      onPhase: event => ctx.postMessage({ type: "phase", id: msg.id, event })
    })
    ctx.postMessage({ type: "result", id: msg.id, result })
  } catch (err) {
    ctx.postMessage({ type: "result", id: msg.id, error: err instanceof ExportJobError ? err.code : "render" })
  } finally {
    running.delete(msg.id)
  }
}
