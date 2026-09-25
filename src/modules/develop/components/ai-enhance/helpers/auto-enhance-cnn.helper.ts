/**
 * CNN-backed Auto-Enhance refinement (PRD FR-AI-001, Phase 3).
 *
 * `computeAutoEnhance`/`estimateAutoWB` (./auto-enhance.ts) are the instant,
 * always-available heuristic. This module is the ONNX model path they were
 * documented to make room for — a ~1.1M-param CNN trained on MIT-Adobe FiveK
 * through a differentiable port of this app's own Light+Color shader (see
 * training/auto-enhance-cnn/README.md).
 *
 * Design follows the masking feature's precedent (modules/develop/components/masking/api/ai-mask.ts):
 * a fixed-size square resize into a CHW float32 tensor, run directly through
 * `AISessionManager`'s low-level primitives — not `runTiledImageModel`, which is
 * shaped for full image-to-image output, not a small regression vector.
 *
 * Auto blends the heuristic with this model per parameter (`blendAutoEnhance`) and applies the result once.
 * `computeAutoEnhanceCNN` never throws — a missing model file, a network hiccup, or a malformed output all
 * resolve to `null`, so the heuristic-only result stands.
 *
 * Known skew: the model was trained on LibRaw renders WITHOUT auto-brightening, while the app decodes RAWs with it
 * on, so it sees brighter photos than it learned from (up to +1.6 EV on 6 of 11 test RAWs, +4.6 EV on a dark
 * scene). The trust weights keep that from dominating; the real fix is retraining on the app's own decode.
 */
import { COLOR_PARAMS, LIGHT_PARAMS } from "@/shared/entities/edit-settings"
import type { EditSettings, ParamMeta } from "@/shared/entities/edit-settings"
import { clamp } from "@/core/helpers"
import { aiSessions } from "@/core/ai/services/ai-session.service"
import { useEditorStore } from "../../../stores/editor.store"
import type { EditorState } from "../../../types/editor.types"

const MODEL_NAME = "auto-enhance-cnn"
const NET_SIZE = 224
const MODELS_BASE = (import.meta.env.VITE_MODELS_BASE_URL as string | undefined) ?? "/models/"

/** Output order the ONNX graph was exported with — must match `PARAM_ORDER` in training/auto-enhance-cnn/model.py. */
const PARAM_ORDER = [
  "exposure",
  "contrast",
  "highlights",
  "shadows",
  "whites",
  "blacks",
  "vibrance",
  "saturation",
  "temp",
  "tint"
] as const

type ParamName = (typeof PARAM_ORDER)[number]

type ParamSpec =
  { kind: "symmetric"; scale: number } | { kind: "piecewise"; neutral: number; down: number; up: number }

/** Mirrors `PARAM_SPEC` in training/auto-enhance-cnn/model.py — how each [-1,1] tanh output maps to app units. */
const PARAM_SPEC: Record<ParamName, ParamSpec> = {
  exposure: { kind: "symmetric", scale: 3.0 },
  contrast: { kind: "symmetric", scale: 100.0 },
  highlights: { kind: "symmetric", scale: 100.0 },
  shadows: { kind: "symmetric", scale: 100.0 },
  whites: { kind: "symmetric", scale: 100.0 },
  blacks: { kind: "symmetric", scale: 100.0 },
  vibrance: { kind: "symmetric", scale: 100.0 },
  saturation: { kind: "symmetric", scale: 100.0 },
  temp: { kind: "piecewise", neutral: 5500, down: 3000, up: 14500 },
  tint: { kind: "symmetric", scale: 100.0 }
}

const PARAM_META: Record<ParamName, ParamMeta> = {
  ...(LIGHT_PARAMS as Record<ParamName, ParamMeta>),
  ...(COLOR_PARAMS as Record<ParamName, ParamMeta>)
}

/**
 * Decodes the model's raw [-1,1] output vector into app units, clamped to each
 * field's real slider range (entities/adjustment/model/defaults.ts) — the same
 * bounds the heuristic already respects. A non-finite element (NaN/Infinity)
 * is dropped rather than propagated: the model output reaches app state
 * directly, so it is treated as untrusted input at this boundary, the same
 * posture `applyPartialSettings` already takes for Auto Enhance/presets.
 * @param raw - The model's output vector.
 * @returns The predicted settings.
 */
export function decodeAutoEnhanceCNNOutput(raw: ArrayLike<number>): Partial<EditSettings> {
  const out: Partial<Record<ParamName, number>> = {}
  PARAM_ORDER.forEach((name, i) => {
    const value = raw[i]
    if (!Number.isFinite(value)) return
    const t = clamp(value, -1, 1)
    const spec = PARAM_SPEC[name]
    const scaled =
      spec.kind === "symmetric" ? t * spec.scale : spec.neutral + (t < 0 ? t * spec.down : t * spec.up)
    const { min, max } = PARAM_META[name]
    out[name] = clamp(scaled, min, max)
  })
  return out as Partial<EditSettings>
}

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
 * [0,1] CHW float32 — ImageNet normalization is baked into the exported graph, so no mean/std here.
 * @param rgba - RGBA pixels.
 * @param size - The square's side.
 * @returns The CHW tensor data.
 */
function toChwTensor(rgba: Uint8ClampedArray, size: number): Float32Array {
  const plane = size * size
  const out = new Float32Array(3 * plane)
  for (let i = 0; i < plane; i++) {
    const src = i * 4
    out[i] = rgba[src] / 255
    out[plane + i] = rgba[src + 1] / 255
    out[2 * plane + i] = rgba[src + 2] / 255
  }
  return out
}

/**
 * HEAD probe, mirroring the same not-bundled-by-default pattern as denoise/super-res (ai-image-ops.ts).
 * @returns True when the model file is served.
 */
async function isModelAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${MODELS_BASE}${MODEL_NAME}.onnx`, { method: "HEAD" })
    return res.ok
  } catch {
    return false
  }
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
  if (!(await isModelAvailable())) return null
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

/**
 * How far the CNN may move each heuristic value: the model's validation R² per parameter (training/auto-enhance-cnn/
 * reports/metrics.json, shipped r2_big checkpoint). Only exposure is learned well; highlights/whites/blacks/vibrance
 * are close to noise (typical error 25–53 slider units), so trusting them fully made Auto jump (e.g. Whites -61).
 * Weighting by R² shrinks each noisy prediction toward the heuristic in proportion to how little it explains.
 * After retraining, copy the weights the training report recommends (training/auto-enhance-cnn evaluate.py §1a,
 * fitted on the validation split to maximise the blended result) instead of re-deriving them from R².
 */
const CNN_TRUST: Partial<Record<keyof EditSettings, number>> = {
  exposure: 0.58,
  contrast: 0.25,
  highlights: 0.12,
  shadows: 0.28,
  whites: 0.15,
  blacks: 0.06,
  vibrance: 0.02,
  saturation: 0.13
}

/**
 * Final Auto values: heuristic + CNN_TRUST × (cnn − heuristic) per field (a field the heuristic leaves out starts from
 * its neutral 0), keeping the heuristic's recovery-only rules — Auto only ever lowers highlights and lifts shadows.
 * Without a CNN result the heuristic stands as is.
 * @param heuristic - The fast histogram estimate.
 * @param cnn - The model's prediction, or null.
 * @returns The Auto values.
 */
export function blendAutoEnhance(
  heuristic: Partial<EditSettings>,
  cnn: Partial<EditSettings> | null
): Partial<EditSettings> {
  if (!cnn) return { ...heuristic }
  const out: Record<string, number> = { ...(heuristic as Record<string, number>) }
  for (const [key, trust] of Object.entries(CNN_TRUST)) {
    const c = (cnn as Record<string, unknown>)[key]
    if (typeof c !== "number" || !Number.isFinite(c)) continue
    const h = (heuristic as Record<string, unknown>)[key]
    const base = typeof h === "number" ? h : 0
    out[key] = base + (trust ?? 0) * (c - base)
  }
  if (typeof out.highlights === "number") out.highlights = Math.min(0, out.highlights)
  if (typeof out.shadows === "number") out.shadows = Math.max(0, out.shadows)
  return out as Partial<EditSettings>
}

const TWEEN_MS = 400

/**
 * Glides the sliders from their current values to `target` over ~400ms (instant under reduced motion), then applies
 * it through `applyAutoEnhance`, so the whole Auto is ONE history entry and one undo step. The frames are live
 * `setAdjustment` previews; only the final apply commits.
 * @param target - The Auto values.
 * @returns A promise that resolves once the values are applied.
 */
export function animateAutoEnhance(target: Partial<EditSettings>): Promise<void> {
  /**
   * The editor slice, read fresh each frame.
   * @returns The editor state and actions.
   */
  const editor = (): EditorState => useEditorStore.getState()
  const keys = Object.keys(target) as (keyof EditSettings)[]
  const from: Partial<Record<keyof EditSettings, number>> = {}
  for (const key of keys) {
    const current = editor().editSettings[key]
    if (typeof current === "number") from[key] = current
  }
  const duration = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : TWEEN_MS

  return new Promise<void>(resolve => {
    const start = performance.now()
    /**
     * One animation frame: eases each slider toward its target, then applies the final values.
     * @param now - The frame timestamp.
     */
    const step = (now: number): void => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration)
      if (t >= 1) {
        editor().applyAutoEnhance(target)
        resolve()
        return
      }
      for (const key of keys) {
        const a = from[key]
        const b = target[key]
        if (typeof a === "number" && typeof b === "number") editor().setAdjustment(key, a + (b - a) * t)
      }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}
