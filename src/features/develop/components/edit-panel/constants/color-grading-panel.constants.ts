import type { ParamMeta } from "@/shared/entities/edit-settings/index"

export const BLENDING_META: ParamMeta = {
  label: "Blending",
  min: 0,
  max: 100,
  step: 1,
  decimals: 0,
  defaultValue: 50
}

export const BALANCE_META: ParamMeta = {
  label: "Balance",
  min: -100,
  max: 100,
  step: 1,
  decimals: 0,
  defaultValue: 0
}

export const HUE_META: ParamMeta = { label: "Hue", min: 0, max: 360, step: 1, decimals: 0, defaultValue: 0 }

export const SAT_META: ParamMeta = { label: "Saturation", min: 0, max: 100, step: 1, decimals: 0, defaultValue: 0 }

export const LUM_META: ParamMeta = {
  label: "Luminance",
  min: -100,
  max: 100,
  step: 1,
  decimals: 0,
  defaultValue: 0
}

export const ZONES = [
  { key: "shadows", label: "Shadows" },
  { key: "midtones", label: "Midtones" },
  { key: "highlights", label: "Highlights" }
] as const
