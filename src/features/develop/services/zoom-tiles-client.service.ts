/**
 * Main-thread client of the zoom-tiles session (ADR-0051). It runs in its own instance of the export worker, so closing
 * a zoom session (photo change, leaving Develop) or finishing an export never stops the other. A hand-rolled RPC like
 * the export client: one session, requests answered tile by tile.
 */
import type { TileRect } from "@/core/render/types/tile.types"
import type { ZoomOpenJob, ZoomOpened, ZoomTileRequest } from "@/core/export/types/zoom-tiles.types"
import type { ZoomWaiter } from "@/features/develop/types/zoom-tiles-client.types"

let worker: Worker | null = null
let nextId = 1
const waiting = new Map<number, ZoomWaiter>()

/**
 * Starts the worker and routes its answers.
 * @returns The worker.
 */
function spawn(): Worker {
  const w = new Worker(new URL("../../../core/workers/export.worker.ts", import.meta.url), { type: "module" })
  w.onmessage = (e: MessageEvent) => {
    const msg = e.data
    const waiter = waiting.get(msg.id)
    if (!waiter) {
      if (msg.type === "zoom-tile") (msg.bitmap as ImageBitmap).close()
      return
    }
    if (msg.type === "zoom-tile") waiter.onTile?.(msg.rect as TileRect, msg.bitmap as ImageBitmap)
    else {
      waiting.delete(msg.id)
      waiter.resolve(msg)
    }
  }
  // A crash (often an out-of-memory kill) ends the session: everything waiting is told it failed.
  w.onerror = () => {
    for (const waiter of waiting.values()) waiter.resolve({ ok: false, reason: "decode" })
    waiting.clear()
    w.terminate()
    if (worker === w) worker = null
  }
  return w
}

/**
 * Opens the photo for zoom in the worker (replacing any earlier session).
 * @param job - The photo, its edits' retouch and the LUT / AI masks.
 * @param transfer - The AI-mask bitmaps, handed over.
 * @returns The source size and backend, or why there is no session.
 */
export function openZoomSession(job: ZoomOpenJob, transfer: Transferable[]): Promise<ZoomOpened> {
  worker ??= spawn()
  const id = nextId++
  return new Promise<ZoomOpened>(resolve => {
    waiting.set(id, { resolve: msg => resolve(msg as ZoomOpened) })
    worker!.postMessage({ type: "zoom-open", id, job }, transfer)
  })
}

/**
 * Asks for tiles. They arrive through `onTile` one by one; `done` resolves when the request ended (finished or
 * cancelled).
 * @param request - Tiles and the state to render them with.
 * @param transfer - AI-mask bitmaps when the request carries a new setup.
 * @param onTile - Called with each tile.
 * @returns The completion promise and a cancel function (the worker stops after its current tile).
 */
export function requestZoomTiles(
  request: ZoomTileRequest,
  transfer: Transferable[],
  onTile: (rect: TileRect, bitmap: ImageBitmap) => void
): { done: Promise<void>; cancel: () => void } {
  const w = worker
  const id = nextId++
  if (!w) return { done: Promise.resolve(), cancel: () => undefined }
  const done = new Promise<void>(resolve => {
    waiting.set(id, { resolve: () => resolve(), onTile })
    w.postMessage({ type: "zoom-tiles", id, request }, transfer)
  })
  return { done, cancel: () => w.postMessage({ type: "cancel", id }) }
}

/** Ends the session: the worker frees its source cache and renderer, then stops. */
export async function closeZoomSession(): Promise<void> {
  const w = worker
  if (!w) return
  worker = null
  const id = nextId++
  await Promise.race([
    new Promise<void>(resolve => {
      waiting.set(id, { resolve: () => resolve() })
      w.postMessage({ type: "zoom-close", id })
    }),
    new Promise<void>(resolve => setTimeout(resolve, 3000))
  ])
  waiting.delete(id)
  w.terminate()
}
