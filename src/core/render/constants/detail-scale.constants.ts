/**
 * Long edge (pixels) at which the detail parameters (sharpening radius, grain size, clarity / noise-reduction blur,
 * mask-refine radius) have the look the user edited at: Develop's working size. Not the per-project preview
 * resolution (ADR-0049).
 */
export const DETAIL_REF_PX = 1920

/** A scale this close to 1 is exactly 1: crop rounding must not move Develop off its bit-identical path. */
export const DETAIL_SNAP = 0.005

/** Standard deviation, in half-resolution texels, of the clarity / noise-reduction blur at scale 1: the variance of the
 * exact 5-tap kernel (weights 0.227…0.016 at 1.5-texel steps), so the scaled Gaussian continues it without a jump. */
export const BLUR_SIGMA_TEXELS = 2.534

/** Taps per side the scaled blur may use (a scale of about 9.8); the shader loop is bounded by it. */
export const BLUR_MAX_TAPS = 64
