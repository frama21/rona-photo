/** The pure ends of the Auto-Enhance CNN: its input tensor, its output in app units, and the blend with the heuristic. */

import { clamp } from "@/core/helpers"
import type { EditSettings } from "@/core/entities/edit-settings"
import { CNN_TRUST, PARAM_META, PARAM_ORDER, PARAM_SPEC } from "@/core/ai/constants"
import type { ParamName } from "@/core/ai/types"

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
    let scaled: number
    if (spec.kind === "symmetric") scaled = t * spec.scale
    else scaled = spec.neutral + t * (t < 0 ? spec.down : spec.up)
    const { min, max } = PARAM_META[name]
    out[name] = clamp(scaled, min, max)
  })
  return out as Partial<EditSettings>
}

/**
 * [0,1] CHW float32 — ImageNet normalization is baked into the exported graph, so no mean/std here.
 * @param rgba - RGBA pixels.
 * @param size - The square's side.
 * @returns The CHW tensor data.
 */
export function toChwTensor(rgba: Uint8ClampedArray, size: number): Float32Array {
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
