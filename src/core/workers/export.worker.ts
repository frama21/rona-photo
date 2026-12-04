/**
 * Export worker entry (TDD §9.3, ADR-0026). Runs the tiled export pipeline for one photo at a time; the main thread
 * only sends the job and receives progress, phase traces and the finished file (an OPFS- or folder-backed File,
 * never a pixel buffer).
 */
/// <reference lib="webworker" />
import { exportPhoto, ExportJobError } from "../export/services/export-photo.service"
import { ZoomSession } from "../export/services/zoom-tiles.service"
import type { PhotoExportJob } from "../export/types/export-job.types"
import type { ZoomOpenJob, ZoomTileRequest } from "../export/types/zoom-tiles.types"

type Incoming =
  | { type: "probe"; id: number }
  | { type: "photo"; id: number; job: PhotoExportJob }
  | { type: "cancel"; id: number }
  | { type: "zoom-open"; id: number; job: ZoomOpenJob }
  | { type: "zoom-tiles"; id: number; request: ZoomTileRequest }
  | { type: "zoom-close"; id: number }

const ctx = self as unknown as DedicatedWorkerGlobalScope
const running = new Map<number, AbortController>()
/** The photo open for full-resolution zoom (ADR-0051), and the chain its open / render / close steps run on. */
let zoom: ZoomSession | null = null
let zoomQueue: Promise<unknown> = Promise.resolve()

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
  if (msg.type === "zoom-open") {
    zoomQueue = zoomQueue.then(async () => {
      await zoom?.dispose().catch(() => undefined)
      zoom = null
      const started = await ZoomSession.start(msg.job).catch(() => ({ ok: false, reason: "unavailable" }) as const)
      if ("session" in started) {
        zoom = started.session
        ctx.postMessage({ type: "zoom-opened", id: msg.id, ok: true, width: zoom.width, height: zoom.height })
      } else ctx.postMessage({ type: "zoom-opened", id: msg.id, ...started })
    })
    return
  }
  if (msg.type === "zoom-tiles") {
    const stop = new AbortController()
    running.set(msg.id, stop)
    zoomQueue = zoomQueue.then(async () => {
      let ok = true
      try {
        await zoom?.render(
          msg.request,
          (rect, bitmap) => ctx.postMessage({ type: "zoom-tile", id: msg.id, rect, bitmap }, [bitmap]),
          stop.signal
        )
      } catch {
        ok = false
      }
      running.delete(msg.id)
      ctx.postMessage({ type: "zoom-done", id: msg.id, ok })
    })
    return
  }
  if (msg.type === "zoom-close") {
    zoomQueue = zoomQueue.then(async () => {
      await zoom?.dispose().catch(() => undefined)
      zoom = null
      ctx.postMessage({ type: "zoom-closed", id: msg.id })
    })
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
