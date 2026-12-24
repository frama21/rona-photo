/**
 * Runs one photo-match fit in a worker of its own (`core/workers/photo-match.worker.ts`), so neither the main thread nor
 * the linear worker (busy with the full decode) is held. The image is copied, not transferred: the GPU source still
 * reads it. Any failure of the worker falls back to fitting on the calling thread.
 */

import { PHOTO_FIT_TIMEOUT_MS } from "@/core/color/profiles/constants"
import type { PhotoFitInput, PhotoFitReply, PhotoMatchResult } from "@/core/color/profiles/types"

/**
 * Posts the job to a new worker and waits for its answer.
 * @param input - The job.
 * @returns The fit's result. Rejects when the worker failed or ran out of time.
 */
async function fitInWorker(input: PhotoFitInput): Promise<PhotoMatchResult | null> {
  const worker = new Worker(new URL("../../../workers/photo-match.worker.ts", import.meta.url), { type: "module" })
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<PhotoFitReply>) =>
        e.data.type === "error" ? reject(new Error(e.data.message)) : resolve(e.data.result)
      worker.onerror = () => reject(new Error("The photo-match worker crashed"))
      timer = setTimeout(() => reject(new Error("The photo-match worker did not answer")), PHOTO_FIT_TIMEOUT_MS)
      worker.postMessage(input)
    })
  } finally {
    clearTimeout(timer)
    worker.terminate()
  }
}

/**
 * Fits a photo's match off the main thread when a worker is available.
 * @param input - The linear image and the preview's pixels.
 * @param fitHere - The same fit on the calling thread (passed in: the helpers call this service).
 * @returns The match, or null when it does not help.
 */
export async function runPhotoFit(
  input: PhotoFitInput,
  fitHere: (input: PhotoFitInput) => Promise<PhotoMatchResult | null>
): Promise<PhotoMatchResult | null> {
  if (typeof Worker === "undefined") return fitHere(input)
  return fitInWorker(input).catch(() => fitHere(input))
}
