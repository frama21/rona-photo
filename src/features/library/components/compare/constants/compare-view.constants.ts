// ---------------------------------------------------------------------------
// Overlay mode
// ---------------------------------------------------------------------------

export const SPLIT_STEP = 2

export const SPLIT_LARGE_STEP = 10

/** Grid classes per number of compared photos (four fall back to a 2×2 grid). */
export const GRID_LAYOUT: Readonly<Record<number, string>> = { 2: "grid-cols-2", 3: "grid-cols-3" }
