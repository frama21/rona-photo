/**
 * PV2 tone sliders (ADR-0024): Highlights, Shadows, Whites, Blacks and Contrast act in linear light before the camera
 * profile, as exposure gains weighted by luminance masks in EV around middle grey. Each mask is a smoothstep between
 * two EV edges; the strength is the gain in EV at slider ±100.
 */

/** Middle grey the EV axis is measured from. */
export const PV2_MID_GREY = 0.18

/** Highlights: mids-to-brights, up to ±1.5 EV. */
export const PV2_HIGHLIGHTS = { from: -0.5, to: 2.5, ev: 1.5 } as const

/** Shadows: darks-to-mids (inverted mask), up to ±1.5 EV. */
export const PV2_SHADOWS = { from: -4.5, to: -0.5, ev: 1.5 } as const

/** Whites: the brightest tones, up to ±1 EV. */
export const PV2_WHITES = { from: 1, to: 3.5, ev: 1 } as const

/** Blacks: the deepest tones (inverted mask), up to ±1 EV. */
export const PV2_BLACKS = { from: -7.5, to: -3.5, ev: 1 } as const

/** Contrast: EV gain per EV away from grey at ±100, over this EV range. */
export const PV2_CONTRAST = { slope: 0.35, min: -6, max: 4 } as const

/** Rec.2020 luminance weights (the working space of the prologue). */
export const REC2020_LUMA: readonly [number, number, number] = [0.2627, 0.678, 0.0593]
