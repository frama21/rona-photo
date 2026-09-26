/**
 * Main-thread client for the export worker — a tiny hand-rolled RPC (no Comlink
 * dependency). Export always renders in the worker (WebGPU, WebGL2 or the CPU path
 * on a 2D OffscreenCanvas); there is no main-thread fallback, because a whole-frame
 * render on the main thread is exactly what crashes mobile tabs.
 */

import type { ComposeExportInput } from "@/core/export/services/export-render.service"
import {
  EXPORT_WORKER_CRASHED,
  EXPORT_WORKER_UNAVAILABLE
} from "@/modules/export/constants/export-worker.constant"
import type { Pending } from "@/modules/export/types/export-worker-client.types"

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
 * Starts the export worker and routes its results and errors to the waiting jobs.
 * @returns The worker.
 */
function spawnWorker(): Worker {
  const w = new Worker(new URL("../../../core/workers/export.worker.ts", import.meta.url), { type: "module" })
  w.onmessage = (e: MessageEvent) => {
    const msg = e.data
    if (msg.type === "result") {
      const p = pending.get(msg.id)
      if (!p) return
      pending.delete(msg.id)
      if (msg.error) p.reject(new Error(msg.error))
      else p.resolve(msg.blob as Blob)
    } else if (msg.type === "probe") {
      const p = pending.get(msg.id)
      if (!p) return
      pending.delete(msg.id)
      workerUsable = msg.canRender === true
      // Resolve the probe with a sentinel; callers ignore its value.
      p.resolve(new Blob())
    }
  }
  // A worker crash (often an OOM kill) rejects everything in flight so the batch
  // marks that photo failed rather than hanging; the next job re-spawns and re-probes.
  w.onerror = () => {
    for (const p of pending.values()) p.reject(new Error(EXPORT_WORKER_CRASHED))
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
  if (workerUsable !== null) return workerUsable
  if (!supportsWorkerExport()) {
    workerUsable = false
    return false
  }
  try {
    worker = spawnWorker()
    const id = nextId++
    await new Promise<void>((resolve, reject) => {
      pending.set(id, { resolve: () => resolve(), reject })
      worker!.postMessage({ type: "probe", id })
    })
  } catch {
    workerUsable = false
  }
  return workerUsable ?? false
}

/**
 * Renders + encodes one photo, off-thread when possible. `transfer` lists the
 * buffers/bitmaps to hand over (source + fresh AI-mask bitmaps) — never the LUT,
 * watermark or EXIF blobs, which are shared/cached and must be cloned.
 * @param input - The render input.
 * @param transfer - Objects to transfer to the worker.
 * @returns The finished file.
 */
export async function renderExportJob(input: ComposeExportInput, transfer: Transferable[]): Promise<Blob> {
  const usable = await ensureProbed()
  if (!usable || !worker) throw new Error(EXPORT_WORKER_UNAVAILABLE)
  const id = nextId++
  return new Promise<Blob>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    worker!.postMessage({ type: "compose", id, input }, transfer)
  })
}

/** Releases the worker after a batch. */
export function disposeExportWorker(): void {
  if (!worker) return
  worker.postMessage({ type: "dispose" })
  worker.terminate()
  worker = null
  workerUsable = null
  pending.clear()
}
