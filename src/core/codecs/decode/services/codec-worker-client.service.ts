/**
 * Runs one job in a codec worker of its own (`core/workers/codec.worker.ts`). The worker ends with the job: a WASM heap
 * never shrinks, and a decoder that trapped on a damaged file is not used again.
 */

import { CODEC_TIMEOUT_MS } from "@/core/codecs/decode/constants"
import type { CodecReply, CodecRequest } from "@/core/codecs/decode/types"

/**
 * Runs a job and waits for its reply.
 * @param request - The job; its `buffer` is transferred, so the caller's is detached afterwards.
 * @param signal - Aborted when the result is no longer needed: the worker is stopped at once.
 * @returns The reply. Rejects when the job failed, crashed the worker, ran out of time or was aborted.
 */
export async function runCodecJob(
  request: CodecRequest,
  signal?: AbortSignal
): Promise<Exclude<CodecReply, { type: "error" }>> {
  signal?.throwIfAborted()
  const worker = new Worker(new URL("../../../workers/codec.worker.ts", import.meta.url), { type: "module" })
  let timer: ReturnType<typeof setTimeout> | undefined
  const stop = new AbortController()
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<CodecReply>) =>
        e.data.type === "error" ? reject(new Error(e.data.message)) : resolve(e.data)
      worker.onerror = e => reject(new Error(`The codec worker crashed: ${e.message || "unknown error"}`))
      timer = setTimeout(
        () => reject(new Error(`The decoder gave no result within ${CODEC_TIMEOUT_MS / 1000}s`)),
        CODEC_TIMEOUT_MS
      )
      signal?.addEventListener(
        "abort",
        () => reject(new DOMException("The decode was superseded", "AbortError")),
        {
          signal: stop.signal
        }
      )
      worker.postMessage(request, [request.buffer])
    })
  } finally {
    clearTimeout(timer)
    stop.abort()
    worker.terminate()
  }
}
