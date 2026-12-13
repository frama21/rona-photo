import type { ParamMeta } from "@/shared/entities/edit-settings"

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
  { key: "highlights", label: "Highlights" },
  { key: "global", label: "Global" }
] as const

/** Zone tab icons (DS GraphEditor `cs-zone`, as in Lightroom): empty ring, grey disc, light disc, half-filled ring. */
export const ZONE_ICON_CLASS: Record<(typeof ZONES)[number]["key"], string> = {
  shadows: "border-2 border-fg-muted",
  midtones: "bg-fg-muted",
  highlights: "bg-foreground",
  global: "border-2 border-foreground bg-linear-to-r from-transparent from-50% to-foreground to-50%"
}
