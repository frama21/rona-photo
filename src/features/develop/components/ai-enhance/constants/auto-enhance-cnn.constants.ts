import type { ParamName, ParamSpec } from "@/features/develop/components/ai-enhance/types/auto-enhance-cnn.types"
import {
  type ParamMeta,
  LIGHT_PARAMS,
  COLOR_PARAMS,
  type EditSettings
} from "@/shared/entities/edit-settings/index"

export const MODEL_NAME = "auto-enhance-cnn"

export const NET_SIZE = 224

export const MODELS_BASE = (import.meta.env.VITE_MODELS_BASE_URL as string | undefined) ?? "/models/"

/** Output order the ONNX graph was exported with — must match `PARAM_ORDER` in training/auto-enhance-cnn/model.py. */
export const PARAM_ORDER = [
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

/** Mirrors `PARAM_SPEC` in training/auto-enhance-cnn/model.py — how each [-1,1] tanh output maps to app units. */
export const PARAM_SPEC: Record<ParamName, ParamSpec> = {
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

export const PARAM_META: Record<ParamName, ParamMeta> = {
  ...(LIGHT_PARAMS as Record<ParamName, ParamMeta>),
  ...(COLOR_PARAMS as Record<ParamName, ParamMeta>)
}

/**
 * How far the CNN may move each heuristic value: the model's validation R² per parameter (training/auto-enhance-cnn/
 * reports/metrics.json, shipped r2_big checkpoint). Only exposure is learned well; highlights/whites/blacks/vibrance
 * are close to noise (typical error 25–53 slider units), so trusting them fully made Auto jump (e.g. Whites -61).
 * Weighting by R² shrinks each noisy prediction toward the heuristic in proportion to how little it explains.
 * After retraining, copy the weights the training report recommends (training/auto-enhance-cnn evaluate.py §1a,
 * fitted on the validation split to maximise the blended result) instead of re-deriving them from R².
 */
export const CNN_TRUST: Partial<Record<keyof EditSettings, number>> = {
  exposure: 0.58,
  contrast: 0.25,
  highlights: 0.12,
  shadows: 0.28,
  whites: 0.15,
  blacks: 0.06,
  vibrance: 0.02,
  saturation: 0.13
}

export const TWEEN_MS = 400
