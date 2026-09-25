/**
 * Channel colors are canvas-only (allowed exception): the CSP-of-theme rule
 * applies to DOM styling; canvas pixels need literal colors.
 *
 * Lightroom-style layering: each channel is a translucent *pure primary* fill,
 * composited additively (`lighter`), so overlaps mix like light — R+G olive/
 * yellow, R+B magenta, G+B cyan, and all three an even neutral gray (equal
 * R=G=B) — then a thin bright outline per channel on top.
 */
export const CHANNELS: Array<{ key: "r" | "g" | "b"; fill: string; line: string }> = [
  { key: "r", fill: "rgba(255, 0, 0, 0.4)", line: "rgba(255, 82, 82, 0.95)" },
  { key: "g", fill: "rgba(0, 255, 0, 0.4)", line: "rgba(96, 230, 96, 0.95)" },
  { key: "b", fill: "rgba(0, 0, 255, 0.4)", line: "rgba(80, 110, 255, 0.95)" }
]

export const LINE_WIDTH = 1.5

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
