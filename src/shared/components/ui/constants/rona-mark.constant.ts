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
 * r, o, n, a as outlines (ADR-0036): [x offset, [path, evenodd][]]. x-height 100, monoline stroke 19, round terminals
 * (capsule stems, a ball on the r's arm), rings of radius 51.5 (1.5 overshoot) for the o and the a's bowl.
 */
export const LETTERS: Array<[number, Array<[string, boolean]>]> = [
  [
    0,
    [
      ["M0 8.5A9.5 9.5 0 0 1 19 8.5V91.5A9.5 9.5 0 0 1 0 91.5Z", false],
      ["M0 40.5A41.5 41.5 0 0 1 41.5 -1H52V18H41.5A22.5 22.5 0 0 0 19 40.5Z", false],
      ["M42.5 8.5A9.5 9.5 0 1 1 61.5 8.5A9.5 9.5 0 1 1 42.5 8.5Z", false]
    ]
  ],
  [
    68.5,
    [
      [
        "M0 50A51.5 51.5 0 1 1 103 50A51.5 51.5 0 1 1 0 50Z M19 50A32.5 32.5 0 1 1 84 50A32.5 32.5 0 1 1 19 50Z",
        true
      ]
    ]
  ],
  [
    184.5,
    [
      ["M0 8.5A9.5 9.5 0 0 1 19 8.5V91.5A9.5 9.5 0 0 1 0 91.5Z", false],
      ["M0 39.5A40.5 40.5 0 0 1 81 39.5H62A21.5 21.5 0 0 0 19 39.5Z", false],
      ["M62 39.5H81V91.5A9.5 9.5 0 0 1 62 91.5Z", false]
    ]
  ],
  [
    278.5,
    [
      [
        "M0 50A51.5 51.5 0 1 1 103 50A51.5 51.5 0 1 1 0 50Z M19 50A32.5 32.5 0 1 1 84 50A32.5 32.5 0 1 1 19 50Z",
        true
      ],
      ["M84 8.5A9.5 9.5 0 0 1 103 8.5V91.5A9.5 9.5 0 0 1 84 91.5Z", false]
    ]
  ]
]

/** Width of the wordmark's viewBox (its height is 108: x-height 100 plus overshoot room). */
export const WORDMARK_WIDTH = 386
