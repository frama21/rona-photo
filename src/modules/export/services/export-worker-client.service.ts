/**
 * Main-thread client for the export worker — a tiny hand-rolled RPC (no Comlink
 * dependency). Feature-detects worker + worker-side WebGL2 up front; if either
 * is missing (older browsers, Safari without OffscreenCanvas-WebGL2) it runs the
 * SAME `composeExport` in-process, so export never regresses — it just loses the
 * off-thread win.
 */
import {
  composeExport,
  disposeComposeRenderer,
  type ComposeExportInput
} from "@/core/export/services/export-render.service"

interface Pending {
  resolve: (blob: Blob) => void
  reject: (err: Error) => void
}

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
  // A worker crash rejects everything in flight so the batch surfaces the error
  // rather than hanging; the next job re-spawns.
  w.onerror = () => {
    for (const p of pending.values()) p.reject(new Error("Export worker crashed"))
    pending.clear()
    worker?.terminate()
    worker = null
    workerUsable = false
  }
  return w
}

/**
 * One-time probe: does a worker exist AND can it run WebGL2?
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
  if (!usable || !worker) {
    // In-process fallback: identical output, on the main thread.
    return composeExport(input)
  }
  const id = nextId++
  return new Promise<Blob>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    worker!.postMessage({ type: "compose", id, input }, transfer)
  })
}

/** Releases the worker (or the in-process renderer) after a batch. */
export function disposeExportWorker(): void {
  if (worker) {
    worker.postMessage({ type: "dispose" })
    worker.terminate()
    worker = null
    workerUsable = null
    pending.clear()
  } else {
    disposeComposeRenderer()
  }
}
