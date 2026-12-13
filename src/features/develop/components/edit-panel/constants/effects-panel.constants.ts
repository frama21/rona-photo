import type { ParamMeta } from "@/shared/entities/edit-settings/index"
import { meta } from "@/features/develop/components/edit-panel/helpers/effects-panel.helpers"

export const VIGNETTE: Array<{ path: string; meta: ParamMeta }> = [
  { path: "vignette.amount", meta: meta("Amount", -100, 100, 0) },
  { path: "vignette.midpoint", meta: meta("Midpoint", 0, 100, 50) },
  { path: "vignette.feather", meta: meta("Feather", 0, 100, 50) },
  { path: "vignette.roundness", meta: meta("Roundness", -100, 100, 0) }
]

export const GRAIN: Array<{ path: string; meta: ParamMeta }> = [
  { path: "grain.amount", meta: meta("Amount", 0, 100, 0) },
  { path: "grain.size", meta: meta("Size", 0, 100, 25) },
  { path: "grain.roughness", meta: meta("Roughness", 0, 100, 50) }
]
