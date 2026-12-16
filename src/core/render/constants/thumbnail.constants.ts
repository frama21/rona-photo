/** Display sizes a thumbnail is emitted at — always all three per regen, so a */
/** photo edited in Develop (filmstrip 'sm') is also correct in the grid ('md') */
/** and compare ('lg') without a second render (matches the storage ThumbSize   */
/** display subset; 'preview' is the editor source and is never written here).  */
export const DISPLAY_SIZES = [
  { name: "sm", maxDimension: 320 },
  { name: "md", maxDimension: 640 },
  { name: "lg", maxDimension: 1280 }
] as const

/** Render once at the largest display size, then downscale the rest. */
export const CAPTURE_MAX = 1280

/** Definite render failures of one `id:sig` before it is left alone (ADR-0048). */
export const MAX_FAILURES = 3
/** Wait before the retry after the 1st, 2nd failure (ms). */
export const FAILURE_BACKOFF_MS = [2000, 8000, 30000] as const

/** `regenerate` result: the RAW's linear source must be decoded again (evicted by the cache limit, or never built). */
export const NEEDS_LINEAR = Symbol("needs-linear")

/** `refresh` result: nothing to do and nothing failed (an unedited RAW without a linear source). */
export const SKIPPED = Symbol("skipped")
