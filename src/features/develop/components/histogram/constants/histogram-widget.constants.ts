/**
 * Channel colors are canvas-only (allowed exception): the CSP-of-theme rule
 * applies to DOM styling; canvas pixels need literal colors.
 *
 * Lightroom-style layering: each channel is a translucent *pure primary* fill,
 * composited additively (`lighter`), so overlaps mix like light — R+G olive/
 * yellow, R+B magenta, G+B cyan, and all three an even neutral gray (equal
 * R=G=B) — then a thin bright outline per channel on top.
 */
/** The three channels as areas in the chart versions of the danger, success and blue tokens (design guide, Histogram). */
export const CHANNELS: Array<{ key: "r" | "g" | "b"; token: string }> = [
  { key: "r", token: "--danger" },
  { key: "g", token: "--success" },
  { key: "b", token: "--accent-blue" }
]

/** Opacity of each channel's area; where they overlap the `screen` blend lightens them. */
export const AREA_OPACITY = 0.55

/** Moving-average radius: enough to settle single-bin noise, not flatten peaks. */
export const SMOOTH_RADIUS = 2

/** Peaks stop just short of the top edge, as in Lightroom. */
export const HEADROOM = 0.08

/**
 * Drag zones (UID §6.2 "drag to adjust exposure"), left to right across the
 * tonal range, exactly as Lightroom splits its histogram. Grabbing the part of
 * the curve you want to move is faster than finding the matching slider, and
 * the end zones are how the black and white points get set.
 *
 * `range` is how far a full-width drag travels, in the slider's own units.
 */
export const DRAG_ZONES: Array<{ path: string; label: string; min: number; max: number; range: number }> = [
  { path: "blacks", label: "Blacks", min: -100, max: 100, range: 200 },
  { path: "shadows", label: "Shadows", min: -100, max: 100, range: 200 },
  { path: "exposure", label: "Exposure", min: -5, max: 5, range: 8 },
  { path: "highlights", label: "Highlights", min: -100, max: 100, range: 200 },
  { path: "whites", label: "Whites", min: -100, max: 100, range: 200 }
]
