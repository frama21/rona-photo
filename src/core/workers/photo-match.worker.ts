/**
 * Photo-match worker entry: block averaging and the fit (ADR-0032), off the main thread. It answers one job and is then
 * terminated by its client.
 */
/// <reference lib="webworker" />
import { fitPhotoPixels } from "../color/profiles/helpers/photo-blocks.helpers"
import type { PhotoFitInput, PhotoFitReply } from "../color/profiles/types/photo-match.types"

const ctx = self as unknown as DedicatedWorkerGlobalScope

/**
 * No time slicing: nothing else waits for this thread.
 * @returns A resolved promise.
 */
const noSlice = (): Promise<void> => Promise.resolve()

ctx.onmessage = async (e: MessageEvent<PhotoFitInput>) => {
  let reply: PhotoFitReply
  try {
    reply = { type: "result", result: await fitPhotoPixels(e.data, noSlice) }
  } catch (error) {
    reply = { type: "error", message: String(error) }
  }
  ctx.postMessage(reply)
}
