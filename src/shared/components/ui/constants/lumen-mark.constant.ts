/**
 * The LUMEN brand (doc 03 §2): a "lens of light" mark — two overlapping rings whose overlap is the lumen — and a
 * wordmark drawn from strokes, so no font file is needed and it renders the same everywhere. Geometry is copied from
 * docs/assets/brand; the overlap gradient is the one place brand colour is not a design token (the mark must
 * look identical on any surface and accent). Rings use `currentColor`; decorative by default (aria-hidden) — pair with
 * a visible or labelled name.
 */
export const OVERLAP = "M32 14.77 A19 19 0 0 0 32 49.23 A19 19 0 0 0 32 14.77 Z"

export const LETTERS: Array<[number, string]> = [
  [0, "M2 2 V26 H19"],
  [30, "M2 2 V17 A9 9 0 0 0 20 17 V2"],
  [61, "M2 26 V2 L14 18 L26 2 V26"],
  [98, "M20 2 H2 V26 H20 M2 14 H17"],
  [129, "M2 26 V2 L22 26 V2"]
]
