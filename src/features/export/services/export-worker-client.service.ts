/**
 * Main-thread client for the export worker — a tiny hand-rolled RPC (no Comlink dependency). Export always runs in
 * the worker (tiled pipeline, ADR-0026); there is no main-thread fallback, because a whole-frame render on the main
 * thread is exactly what crashes mobile tabs.
 */

import type { PhotoExportJob, PhotoExportResult } from "@/core/export/types"
import { ExportPhotoError } from "@/features/export/services/export-photo-error.service"
import type { Pending, PhotoCallbacks } from "@/features/export/types"

let worker: Worker | null = null
let workerUsable: boolean | null = null // null = not probed yet
let nextId = 1
const pending = new Map<number, Pending>()

/**
 * Whether export can run in a worker at all.
 * @returns True when Worker and OffscreenCanvas exist.
 */
function supportsWorkerExport(): boolean {
  return typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined"
}

/**
 * Starts the export worker and routes its messages to the waiting photo.
 * @returns The worker.
 */
function spawnWorker(): Worker {
  const w = new Worker(new URL("../../../core/workers/export.worker.ts", import.meta.url), { type: "module" })
  w.onmessage = (e: MessageEvent) => {
    const msg = e.data
    const p = pending.get(msg.id)
    if (!p) return
    if (msg.type === "progress") p.onProgress?.({ band: msg.band, bands: msg.bands })
    else if (msg.type === "phase") p.onPhase?.(msg.event)
    else if (msg.type === "probe") {
      pending.delete(msg.id)
      workerUsable = msg.canRender === true
      p.resolve(null as unknown as PhotoExportResult)
    } else if (msg.type === "result") {
      pending.delete(msg.id)
      if (msg.error) p.reject(new ExportPhotoError(msg.error))
      else p.resolve(msg.result as PhotoExportResult)
    }
  }
  // A worker crash (often an OOM kill) fails the photo in flight; the next photo respawns the worker.
  w.onerror = () => {
    for (const p of pending.values()) p.reject(new ExportPhotoError("crashed"))
    pending.clear()
    worker?.terminate()
    worker = null
    workerUsable = null
  }
  return w
}

/**
 * One-time probe: does a worker exist AND can it render (GPU or 2D canvas)?
 * @returns True when the worker can render.
 */
async function ensureProbed(): Promise<boolean> {
  if (workerUsable !== null && worker) return workerUsable
  if (!supportsWorkerExport()) {
    workerUsable = false
    return false
  }
  try {
    worker = spawnWorker()
    const id = nextId++
    await new Promise<unknown>((resolve, reject) => {
      pending.set(id, { resolve, reject })
      worker!.postMessage({ type: "probe", id })
    })
  } catch {
    workerUsable = false
  }
  return workerUsable ?? false
}

/**
 * Exports one photo in the worker. `transfer` hands over the AI-mask bitmaps; the source, LUT, watermark and EXIF
 * blobs are cloned (a Blob clone shares the underlying data).
 * @param job - The photo.
 * @param transfer - Objects to transfer.
 * @param callbacks - Band progress and phase traces.
 * @returns The finished file, and a cancel function.
 */
export function exportPhotoInWorker(
  job: PhotoExportJob,
  transfer: Transferable[],
  callbacks: PhotoCallbacks
): { done: Promise<PhotoExportResult>; cancel: () => void } {
  const id = nextId++
  let cancelled = false
  const done = (async () => {
    const usable = await ensureProbed()
    if (cancelled) throw new ExportPhotoError("cancelled")
    if (!usable || !worker) throw new ExportPhotoError("unavailable")
    return new Promise<PhotoExportResult>((resolve, reject) => {
      pending.set(id, { resolve, reject, ...callbacks })
      worker!.postMessage({ type: "photo", id, job }, transfer)
    })
  })()
  return {
    done,
    cancel: () => {
      cancelled = true
      worker?.postMessage({ type: "cancel", id })
    }
  }
}

/** Releases the worker after a batch. A photo still waiting for it is settled as cancelled. */
export function disposeExportWorker(): void {
  if (!worker) return
  worker.terminate()
  worker = null
  workerUsable = null
  for (const p of pending.values()) p.reject(new ExportPhotoError("cancelled"))
  pending.clear()
}
