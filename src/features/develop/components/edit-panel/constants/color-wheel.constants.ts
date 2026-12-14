export const FIELD_KEYS = {
  hue: "develop.color-wheel.field-hue",
  sat: "develop.color-wheel.field-sat",
  lum: "develop.color-wheel.field-lum"
} as const

export const WHEEL_HUE_GRADIENT =
  "conic-gradient(from 0deg, hsl(0 90% 55%), hsl(60 90% 55%), hsl(120 90% 45%), hsl(180 90% 50%), hsl(240 90% 60%), hsl(300 90% 55%), hsl(0 90% 55%))"

export const WHEEL_SAT_GRADIENT = "radial-gradient(circle, hsl(0 0% 100%) 0%, hsl(0 0% 100% / 0) 72%)"

/** The wheel's hue ring unrolled, for a Hue slider track (same stops, one source of truth). */
export const HUE_TRACK_GRADIENT = WHEEL_HUE_GRADIENT.replace(
  "conic-gradient(from 0deg,",
  "linear-gradient(to right,"
)
