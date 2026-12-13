/**
 * Linear worker entry: RAW → PV2 linear conversion and the linear cache codec, off the main thread. Thin shell over
 * `createLinearHandler`; the buffers in each reply are transferred, never copied.
 */
/// <reference lib="webworker" />
import { createLinearHandler } from "../codecs/decode/helpers/linear-worker.helpers"
import type { LinearWorkerRequest } from "../codecs/decode/types/linear-worker.types"

const handle = createLinearHandler()
const ctx = self as unknown as DedicatedWorkerGlobalScope

ctx.onmessage = async (e: MessageEvent<LinearWorkerRequest>) => {
  const { reply, transfer } = await handle(e.data)
  ctx.postMessage(reply, transfer)
}
