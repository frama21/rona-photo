/**
 * CNN-backed Auto-Enhance refinement (PRD FR-AI-001, Phase 3).
 *
 * `computeAutoEnhance`/`estimateAutoWB` (../helpers/auto-enhance.helpers.ts) are the instant, always-available
 * heuristic. This module is the ONNX model path they were documented to make room for — a ~1.1M-param CNN trained on
 * MIT-Adobe FiveK through a differentiable port of this app's own Light+Color shader (see
 * training/auto-enhance-cnn/README.md).
 *
 * Design follows subject-mask.service.ts: a fixed-size square resize into a CHW float32 tensor, run directly through
 * `AISessionManager`'s low-level primitives — not `runTiledImageModel`, which is shaped for full image-to-image
 * output, not a small regression vector.
 *
 * Auto blends the heuristic with this model per parameter (`blendAutoEnhance`) and applies the result once.
 * `computeAutoEnhanceCNN` never throws — a missing model file, a network hiccup, or a malformed output all
 * resolve to `null`, so the heuristic-only result stands.
 *
 * Known skew: the model was trained on LibRaw renders WITHOUT auto-brightening, while the app decodes RAWs with it
 * on, so it sees brighter photos than it learned from (up to +1.6 EV on 6 of 11 test RAWs, +4.6 EV on a dark
 * scene). The trust weights keep that from dominating; the real fix is retraining on the app's own decode.
 */

import type { EditSettings } from "@/core/entities/edit-settings"
import { MODEL_NAME, NET_SIZE } from "@/core/ai/constants"
import { decodeAutoEnhanceCNNOutput, toChwTensor } from "@/core/ai/helpers"
import { aiSessions } from "./ai-session.service"
import { isModelAvailable } from "./model-store.service"

/**
 * Resizes to a plain (non-letterboxed) size×size square, matching the training pipeline's PIL resize.
 * @param imageData - The sampled photo.
 * @param size - The square's side.
 * @returns RGBA pixels.
 */
function drawToSquareRGBA(imageData: ImageData, size: number): Uint8ClampedArray {
  const src = new OffscreenCanvas(imageData.width, imageData.height)
  src.getContext("2d")!.putImageData(imageData, 0, 0)
  const dst = new OffscreenCanvas(size, size)
  const ctx = dst.getContext("2d", { willReadFrequently: true })!
  ctx.drawImage(src, 0, 0, imageData.width, imageData.height, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size).data
}

/**
 * Runs the Auto-Enhance CNN on `imageData` (the same sampled bitmap the
 * heuristic already ran on) and returns predicted Light/Color values, or
 * `null` if the model isn't installed or inference fails for any reason.
 *
 * Never throws — this is a best-effort background refinement, not a required
 * step, so every failure mode degrades to "the heuristic result stands."
 * @param imageData - The sampled photo.
 * @returns The predicted settings, or null.
 */
export async function computeAutoEnhanceCNN(imageData: ImageData): Promise<Partial<EditSettings> | null> {
  if (!(await isModelAvailable(MODEL_NAME))) return null
  try {
    const rgba = drawToSquareRGBA(imageData, NET_SIZE)
    const tensor = await aiSessions.createTensor(toChwTensor(rgba, NET_SIZE), [1, 3, NET_SIZE, NET_SIZE])
    const outputs = await aiSessions.run(MODEL_NAME, tensor)
    const session = await aiSessions.loadModel(MODEL_NAME, "Auto-Enhance AI")
    const raw = outputs[session.outputNames[0]].data as Float32Array
    return decodeAutoEnhanceCNNOutput(raw)
  } catch {
    return null
  }
}
