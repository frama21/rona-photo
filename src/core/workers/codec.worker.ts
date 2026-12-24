/**
 * Codec worker entry: RONA's own WASM decoders (JPEG XL, JPEG 2000, VC-5), off the main thread. Thin shell over
 * `handleCodecRequest`; it answers one job and is then terminated by its client.
 */
/// <reference lib="webworker" />
import { handleCodecRequest } from "../codecs/decode/services/codec-worker.service"
import type { CodecRequest } from "../codecs/decode/types/codec-worker.types"

const ctx = self as unknown as DedicatedWorkerGlobalScope

ctx.onmessage = async (e: MessageEvent<CodecRequest>) => {
  const { reply, transfer } = await handleCodecRequest(e.data)
  ctx.postMessage(reply, transfer)
}
