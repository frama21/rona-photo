/**
 * Pure message handler of the linear worker (RAW → linear conversion and the linear cache codec). Kept out of the
 * worker file so it runs, and is tested, without a `Worker`. Worker-safe: no DOM.
 */

import type { LinearWorkerRequest, LinearWorkerResult } from "@/core/codecs/decode/types"
import { buildLibRawLinearLut, buildLinearImage, decodeLinearCache, encodeLinearCache } from "@/core/color/helpers"

/**
 * Makes the request handler. The LibRaw 16-bit code → linear table is built on the first conversion and kept for the
 * handler's life (the worker's).
 * @returns A function that handles one request; a failure becomes an `error` reply, never a throw.
 */
export function createLinearHandler(): (msg: LinearWorkerRequest) => Promise<LinearWorkerResult> {
  let lut: Float32Array | null = null
  /**
   * Handles one request.
   * @param msg - The request.
   * @returns The reply and the buffers to transfer with it.
   */
  return async msg => {
    try {
      if (msg.type === "probe") return { reply: { type: "probe", id: msg.id }, transfer: [] }
      if (msg.type === "to-linear") {
        lut ??= buildLibRawLinearLut()
        // Synchronous variant: nothing to yield to inside a worker.
        const image = buildLinearImage(msg.data, msg.width, msg.height, msg.colors, lut, msg.color, msg.maxDim)
        return { reply: { type: "linear", id: msg.id, image }, transfer: [image.data.buffer] }
      }
      if (msg.type === "encode-cache") {
        const blob = await encodeLinearCache(msg.image, msg.meta)
        return { reply: { type: "cache", id: msg.id, blob }, transfer: [] }
      }
      const image = await decodeLinearCache(msg.buffer)
      return { reply: { type: "linear", id: msg.id, image }, transfer: image ? [image.data.buffer] : [] }
    } catch (err) {
      return {
        reply: { type: "error", id: msg.id, message: err instanceof Error ? err.message : String(err) },
        transfer: []
      }
    }
  }
}
