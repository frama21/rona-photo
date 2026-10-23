/**
 * The RONA brand (doc 03 §2): a "lens of light" mark — two overlapping rings whose overlap is the rona — and a
 * wordmark drawn from strokes, so no font file is needed and it renders the same everywhere. Geometry is copied from
 * docs/assets/brand; the overlap gradient is the one place brand colour is not a design token (the mark must
 * look identical on any surface and accent). Rings use `currentColor`; decorative by default (aria-hidden) — pair with
 * a visible or labelled name.
 */
export const OVERLAP = "M32 14.77 A19 19 0 0 0 32 49.23 A19 19 0 0 0 32 14.77 Z"

/** R, O, N, A: 24 px tall (y 2 to 26), the same stroke geometry as the mark; x is each letter's offset. */
export const LETTERS: Array<[number, string]> = [
  [0, "M2 26 V2 H14 A6 6 0 0 1 14 14 H2 M12 14 L21 26"],
  [31, "M12 2 A10 12 0 0 0 12 26 A10 12 0 0 0 12 2 Z"],
  [63, "M2 26 V2 L22 26 V2"],
  [95, "M2 26 L12 2 L22 26 M5.5 18 H18.5"]
]

/** Width of the wordmark's viewBox (its height is 32). */
export const WORDMARK_WIDTH = 121
