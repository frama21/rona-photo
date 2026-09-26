// sRGB-linear → target-linear, D65 (standard primaries, Lindbloom). Every row
// sums to 1, so neutral grays map to themselves and never pick up a tint.
export const M_DISPLAY_P3 = [
  [0.8224621, 0.177538, 0.0],
  [0.0331941, 0.9668058, 0.0],
  [0.0170827, 0.0723974, 0.9105199]
] as const

export const M_ADOBE_RGB = [
  [0.715165, 0.284835, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.041176, 0.958824]
] as const

/** Adobe RGB (1998) encoding gamma = 563/256. */
export const ADOBE_GAMMA = 2.19921875
