export const MASK_KINDS: ReadonlySet<string> = new Set([
  "brush",
  "linear",
  "radial",
  "ai-subject",
  "ai-background"
])

export const COMBINE_MODES: ReadonlySet<string> = new Set(["new", "add", "subtract", "intersect"])

/** Masking panel capacity (Security.md §7: "≤ 8 masks/image"); also enforced client-side when adding one by hand. */
export const MAX_MASKS_PER_IMAGE = 8

// Bound the two attacker-controlled counts so a tiny sidecar can't declare a
// multi-million-point brush that stalls mask rasterization.
export const MAX_STROKES = 4000

export const MAX_POINTS_PER_STROKE = 50000
