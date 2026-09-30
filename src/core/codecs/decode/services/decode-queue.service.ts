/**
 * The one-at-a-time queue in front of LibRaw (its WASM working set is large). Decodes someone is waiting for go first;
 * background decodes (read-ahead, warm-up) wait their turn, are dropped when nobody wants them any more, and a running
 * background decode is stopped as soon as a foreground one arrives — opening a photo never waits behind speculative work.
 */

import type { DecodePriority, WaitingDecode } from "@/core/codecs/decode/types/decode-queue.types"

const waiting: WaitingDecode[] = []
let running: { priority: DecodePriority; abort: AbortController } | null = null
let seq = 0

/**
 * The error of a decode that was dropped or stopped because nobody needs it any more.
 * @returns The error.
 */
function superseded(): DOMException {
  return new DOMException("The decode was superseded", "AbortError")
}

/** Stops a running background decode when a foreground one is waiting. */
function interruptBackground(): void {
  if (running && running.priority.level > 0 && waiting.some(w => w.priority.level === 0)) running.abort.abort()
}

/** Starts the next decode when none is running: foreground before background, first come first served. */
function pump(): void {
  if (running) return
  for (let i = waiting.length - 1; i >= 0; i--) {
    if (waiting[i].signal?.aborted) waiting.splice(i, 1)[0].reject(superseded())
  }
  if (waiting.length === 0) return
  let best = 0
  for (let i = 1; i < waiting.length; i++) {
    const a = waiting[i]
    const b = waiting[best]
    if (a.priority.level < b.priority.level || (a.priority.level === b.priority.level && a.seq < b.seq)) best = i
  }
  const next = waiting.splice(best, 1)[0]
  const abort = new AbortController()
  const current = { priority: next.priority, abort }
  running = current
  // The caller walking away stops the decode it asked for, once it is running too.
  next.signal?.addEventListener("abort", () => abort.abort(), { once: true })
  next
    .job(abort.signal)
    .then(next.resolve as (v: unknown) => void, next.reject)
    .finally(() => {
      running = null
      pump()
    })
  interruptBackground()
}

/**
 * Queues a decode.
 * @param job - Runs the decode; must stop (reject) when its signal aborts.
 * @param opts - The caller's signal (aborted when the result is not needed) and the decode's priority.
 * @returns The job's result; rejects with an AbortError when it was dropped or stopped.
 */
export function enqueueDecode<T>(
  job: (abort: AbortSignal) => Promise<T>,
  opts: { signal?: AbortSignal; priority?: DecodePriority } = {}
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    waiting.push({
      job,
      priority: opts.priority ?? { level: 0 },
      signal: opts.signal,
      seq: seq++,
      resolve: resolve as (value: never) => void,
      reject
    })
    interruptBackground()
    pump()
  })
}

/** Re-ranks the queue after a background decode was promoted (someone started waiting for it). */
export function decodePriorityChanged(): void {
  interruptBackground()
}
