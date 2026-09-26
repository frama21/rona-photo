import type { ColorRange, ParamMeta } from "@/shared/entities/edit-settings/index"

/* Inline hsl() allowed for these 8 color-range swatches (see slice rules). */
export const SWATCH_COLORS: Record<ColorRange, string> = {
  red: "hsl(0 72% 51%)",
  orange: "hsl(28 85% 52%)",
  yellow: "hsl(52 90% 50%)",
  green: "hsl(120 55% 42%)",
  aqua: "hsl(180 60% 45%)",
  blue: "hsl(220 75% 55%)",
  purple: "hsl(275 65% 55%)",
  magenta: "hsl(315 70% 52%)"
}

export const CHANNELS = [
  { key: "hue", label: "Hue" },
  { key: "sat", label: "Saturation" },
  { key: "lum", label: "Luminance" }
] as const

export const RANGE_META: ParamMeta = {
  label: "Range",
  min: -100,
  max: 100,
  step: 1,
  decimals: 0,
  defaultValue: 0
}
