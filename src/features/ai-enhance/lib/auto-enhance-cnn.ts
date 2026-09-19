/**
 * CNN-backed Auto-Enhance / Auto WB refinement (PRD FR-AI-001/003, Phase 3).
 *
 * `computeAutoEnhance`/`estimateAutoWB` (./auto-enhance.ts) are the instant,
 * always-available heuristic. This module is the ONNX model path they were
 * documented to make room for — a ~1.1M-param CNN trained on MIT-Adobe FiveK
 * through a differentiable port of this app's own Light+Color shader (see
 * docs/AUTO_ENHANCE_CNN_PROPOSAL.md and training/auto-enhance-cnn/).
 *
 * Design follows the masking feature's precedent (features/masking/api/ai-mask.ts):
 * a fixed-size square resize into a CHW float32 tensor, run directly through
 * `AISessionManager`'s low-level primitives — not `runTiledImageModel`, which is
 * shaped for full image-to-image output, not a small regression vector.
 *
 * Callers keep the heuristic as the instant result and treat this as a
 * background refinement: `computeAutoEnhanceCNN` never throws — a missing model
 * file, a network hiccup, or a malformed output all resolve to `null` so the
 * heuristic-only result silently stands, exactly like the existing 🟡/🧩 status.
 */
import { useAppStore } from "@app/store"
import { COLOR_PARAMS, LIGHT_PARAMS } from "@engine/domain/edit-settings"
import type { EditSettings, ParamMeta } from "@engine/domain/edit-settings"
import { clamp } from "@shared/lib/math"
import { aiSessions } from "../api/ai-session"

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

/** Resizes to a plain (non-letterboxed) size×size square, matching the training pipeline's PIL resize. */
function drawToSquareRGBA(imageData: ImageData, size: number): Uint8ClampedArray {
  const src = new OffscreenCanvas(imageData.width, imageData.height)
  src.getContext("2d")!.putImageData(imageData, 0, 0)
  const dst = new OffscreenCanvas(size, size)
  const ctx = dst.getContext("2d", { willReadFrequently: true })!
  ctx.drawImage(src, 0, 0, imageData.width, imageData.height, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size).data
}

/** [0,1] CHW float32 — ImageNet normalization is baked into the exported graph, so no mean/std here. */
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

/** HEAD probe, mirroring the same not-bundled-by-default pattern as denoise/super-res (ai-image-ops.ts). */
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

const REFINE_TWEEN_MS = 400

/**
 * Morphs current Light/Color values toward `target` over ~400ms rather than
 * snapping, then commits one history entry ("AI Refine") — the progressive-
 * enhancement UX in docs/AUTO_ENHANCE_CNN_PROPOSAL.md §6. Store actions stay
 * synchronous (matching every other slice action); this orchestrates plain
 * per-frame `setAdjustment` calls instead of adding async surface to the store.
 */
export function applyAutoEnhanceCNNResult(target: Partial<EditSettings>): Promise<void> {
  const editSettings = useAppStore.getState().editor.editSettings
  const keys = Object.keys(target) as (keyof EditSettings)[]
  const from: Partial<Record<keyof EditSettings, number>> = {}
  for (const key of keys) {
    const current = editSettings[key]
    if (typeof current === "number") from[key] = current
  }

  return new Promise<void>(resolve => {
    const start = performance.now()
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / REFINE_TWEEN_MS)
      for (const key of keys) {
        const a = from[key]
        const b = target[key]
        if (typeof a !== "number" || typeof b !== "number") continue
        useAppStore.getState().editor.setAdjustment(key, a + (b - a) * t)
      }
      if (t < 1) {
        requestAnimationFrame(step)
      } else {
        useAppStore.getState().editor.commitHistory("AI Refine")
        resolve()
      }
    }
    requestAnimationFrame(step)
  })
}
