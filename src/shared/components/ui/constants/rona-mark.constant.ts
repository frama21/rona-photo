/**
 * The RONA brand (ADR-0035, UI/UX §2): a soft-cornered frame — the untouched original — with the ember light on its
 * top-right corner, a clear gap between them: the edit, the _rona_. Geometry on a 256-unit canvas, copied from
 * `markGeometry()` in scripts/build-brand.mjs (which also draws docs/assets/brand); change both together.
 */
export const MARK = {
  frame:
    "M57.22 88.45H92.61A74.94 74.94 0 0 0 167.55 163.39V198.78A31.22 31.22 0 0 1 136.33 230H57.22A31.22 31.22 0 0 1 26 198.78V119.67A31.22 31.22 0 0 1 57.22 88.45Z",
  cx: 167.55,
  cy: 88.45,
  r: 62.45
}

/** The 16–31 px cut: a wider gap, so the light never merges into the frame at small sizes. */
export const MARK_SMALL = {
  frame:
    "M53.34 86.99H89.09A79.92 79.92 0 0 0 169.01 166.91V202.66A27.34 27.34 0 0 1 141.67 230H53.34A27.34 27.34 0 0 1 26 202.66V114.33A27.34 27.34 0 0 1 53.34 86.99Z",
  cx: 169.01,
  cy: 86.99,
  r: 60.99
}

/** Below this size (px) the mark uses MARK_SMALL. */
export const SMALL_MARK_BELOW = 32

/**
 * R, O, N, A as outlines: [x offset, [path, evenodd][]]. Cap height 100, stem 16, diagonals at 60°/75°; the O's
 * counter is nudged up-right, so the ring is heavier at the lower left (the "flush").
 */
export const LETTERS: Array<[number, Array<[string, boolean]>]> = [
  [
    0,
    [
      ["M0 0H38A31 31 0 0 1 38 62H0Z M16 16H38A15 15 0 0 1 38 46H16Z", true],
      ["M0 0H16V100H0Z M27 56H47L72.4 100H52.4Z", false]
    ]
  ],
  [
    86,
    [
      [
        "M50 -1.5A51.5 51.5 0 1 1 50 101.5A51.5 51.5 0 1 1 50 -1.5Z M54 18.5A35 35 0 1 0 54 88.5A35 35 0 1 0 54 18.5Z",
        true
      ]
    ]
  ],
  [202, [["M0 0H18L60 72.75V0H76V100H58L16 27.25V100H0Z", false]]],
  [
    288,
    [
      ["M5.2 100L32 0H52L78.8 100H60.8L42 29.8L23.2 100Z", false],
      ["M28 62H56V76H28Z", false]
    ]
  ]
]

/** Width of the wordmark's viewBox (its height is 108: cap height 100 plus overshoot room). */
export const WORDMARK_WIDTH = 371
