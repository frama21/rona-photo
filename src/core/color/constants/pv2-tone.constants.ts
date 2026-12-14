/**
 * PV2 tone sliders (ADR-0024; ranges and strengths recalibrated so a slider value moves a RAW like it moves a
 * display-referred photo, which keeps Auto, presets and Sync consistent across RAW and non-RAW — ADR-0025): Highlights, Shadows, Whites, Blacks and Contrast act in linear light before the camera
 * profile, as exposure gains weighted by luminance masks in EV around middle grey. Each mask is a smoothstep between
 * two EV edges; the strength is the gain in EV at slider ±100.
 */

/** Middle grey the EV axis is measured from. */
export const PV2_MID_GREY = 0.18

/** Highlights: mids-to-brights, up to ±1.5 EV. */
export const PV2_HIGHLIGHTS = { from: -0.5, to: 2.5, ev: 0.45 } as const

/** Shadows: darks-to-mids (inverted mask), up to ±1.5 EV. */
export const PV2_SHADOWS = { from: -5.5, to: 0, ev: 6 } as const

/** Whites: the brightest tones, up to ±1 EV. */
export const PV2_WHITES = { from: 0.5, to: 2.5, ev: 0.75 } as const

/** Blacks: the deepest tones (inverted mask), up to ±1 EV. */
export const PV2_BLACKS = { from: -6.5, to: -1.5, ev: 1.8 } as const

/** Contrast: EV gain per EV away from grey at ±100, over this EV range. */
export const PV2_CONTRAST = { slope: 0.52, min: -6, max: 4 } as const

/** Rec.2020 luminance weights (the working space of the prologue). */
export const REC2020_LUMA: readonly [number, number, number] = [0.2627, 0.678, 0.0593]
