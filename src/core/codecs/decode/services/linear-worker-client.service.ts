/**
 * Main-thread client of the linear worker (`core/workers/linear.worker.ts`): RAW → linear conversion and the linear
 * cache codec off the main thread, with zero-copy transfers. One worker, created lazily and reused. When it cannot
 * be created, fails its probe or crashes, callers fall back to the same pure functions on the main thread.
 */

import type { LinearCacheMeta, LinearImage, RawColor } from "@/core/color/types"
import { decodeLinearCache, encodeLinearCache } from "@/core/color/helpers"
import { PROBE_TIMEOUT_MS } from "@/core/codecs/decode/constants"
import type { LinearWorkerReply, LinearWorkerRequest, PendingLinear, RawPixels } from "@/core/codecs/decode/types"

let worker: Promise<Worker | null> | null = null
let broken = false
let nextId = 1
const pending = new Map<number, PendingLinear>()

/**
 * Fails every request in flight and drops the worker (after a crash or a failed probe).
 * @param w - The worker that died.
 * @param reason - Why.
 */
function retire(w: Worker, reason: Error): void {
  broken = true
  try {
    w.terminate()
  } catch {
    /* already gone */
  }
  for (const p of pending.values()) p.reject(reason)
  pending.clear()
  worker = Promise.resolve(null)
}

/**
 * Starts the worker and waits for its probe reply.
 * @returns The worker, or null when none can run.
 */
async function spawn(): Promise<Worker | null> {
  if (broken || typeof Worker === "undefined") return null
  let w: Worker
  try {
    w = new Worker(new URL("../../../workers/linear.worker.ts", import.meta.url), { type: "module" })
  } catch {
    broken = true
    return null
  }
  w.onmessage = (e: MessageEvent<LinearWorkerReply>) => {
    const p = pending.get(e.data.id)
    if (!p) return // aborted meanwhile
    pending.delete(e.data.id)
    p.resolve(e.data)
  }
  w.onerror = () => retire(w, new Error("The linear worker crashed"))
  try {
    const id = nextId++
    let timer: ReturnType<typeof setTimeout> | undefined
    await new Promise<LinearWorkerReply>((resolve, reject) => {
      pending.set(id, { resolve, reject })
      timer = setTimeout(() => reject(new Error("The linear worker did not answer")), PROBE_TIMEOUT_MS)
      w.postMessage({ type: "probe", id } satisfies LinearWorkerRequest)
    }).finally(() => clearTimeout(timer))
    return w
  } catch {
    retire(w, new Error("The linear worker is unusable"))
    return null
  }
}

/**
 * The shared worker, created on first use.
 * @returns The worker, or null (use the main-thread fallback).
 */
function getWorker(): Promise<Worker | null> {
  worker ??= spawn()
  return worker
}

/**
 * Sends a request and waits for its reply.
 * @param w - The worker.
 * @param build - Builds the request from its id.
 * @param transfer - Buffers handed over with it.
 * @param signal - Aborts the wait (the worker still finishes; its reply is dropped).
 * @returns The reply (an `error` reply throws).
 */
function call(
  w: Worker,
  build: (id: number) => LinearWorkerRequest,
  transfer: Transferable[],
  signal?: AbortSignal
): Promise<LinearWorkerReply> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    /**
     * The error of a superseded call.
     * @returns An AbortError, like the decode queue's.
     */
    const abortError = () => new DOMException("The decode was superseded", "AbortError")
    if (signal?.aborted) return reject(abortError())
    signal?.addEventListener(
      "abort",
      () => {
        pending.delete(id)
        reject(abortError())
      },
      { once: true }
    )
    pending.set(id, {
      resolve: r => (r.type === "error" ? reject(new Error(r.message)) : resolve(r)),
      reject
    })
    w.postMessage(build(id), transfer)
  })
}

/**
 * Converts LibRaw's pixels to a linear image in the worker. The pixel buffer is TRANSFERRED (`px.data` is detached
 * afterwards, exactly like handing it to any consumer once); the result's buffer is transferred back. Returns null
 * only when no worker is available, before anything was transferred, so the caller can convert on the main thread.
 * @param px - The pixels from LibRaw.
 * @param color - The camera colour.
 * @param maxDim - Longest output side (omit for full size).
 * @param signal - Aborted when the result is no longer needed.
 * @returns The linear image, or null when there is no worker.
 */
export async function toLinearInWorker(
  px: RawPixels,
  color: RawColor,
  maxDim?: number,
  signal?: AbortSignal
): Promise<LinearImage | null> {
  const w = await getWorker()
  if (!w) return null
  // A view onto part of a bigger (or shared) buffer cannot be transferred whole: copy it out first.
  const whole = px.data.byteOffset === 0 && px.data.byteLength === px.data.buffer.byteLength
  const data = whole && px.data.buffer instanceof ArrayBuffer ? px.data : px.data.slice()
  const reply = await call(
    w,
    id => ({ type: "to-linear", id, data, width: px.width, height: px.height, colors: px.colors, color, maxDim }),
    [data.buffer as ArrayBuffer],
    signal
  )
  return reply.type === "linear" ? reply.image : null
}

/**
 * Encodes a linear image for the cache in the worker. The caller keeps using `img` (it is still the GPU source), so
 * the half-float buffer is COPIED (`slice`, about 20 MB at 1920 px) and the copy transferred; the Blob comes back
 * by reference. Falls back to the main thread when the worker is missing or fails.
 * @param img - The linear image.
 * @param meta - Where it came from and the sensor size.
 * @returns The cache blob.
 */
export async function encodeLinearCacheOffThread(img: LinearImage, meta?: LinearCacheMeta): Promise<Blob> {
  const w = await getWorker()
  if (w)
    try {
      const copy = { ...img, data: img.data.slice() }
      const reply = await call(w, id => ({ type: "encode-cache", id, image: copy, meta }), [copy.data.buffer])
      if (reply.type === "cache") return reply.blob
    } catch {
      /* fall back below */
    }
  return encodeLinearCache(img, meta)
}

/**
 * Decodes a cached linear image in the worker. `buffer` is TRANSFERRED in (detached afterwards), the image's buffer
 * transferred back. A worker failure reads as a cache miss (null), since the bytes are gone.
 * @param buffer - The cache file's bytes.
 * @returns The linear image, or null.
 */
export async function decodeLinearCacheOffThread(buffer: ArrayBuffer): Promise<LinearImage | null> {
  const w = await getWorker()
  if (!w) return decodeLinearCache(buffer)
  try {
    const reply = await call(w, id => ({ type: "decode-cache", id, buffer }), [buffer])
    return reply.type === "linear" ? reply.image : null
  } catch {
    return null
  }
}
