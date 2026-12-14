/**
 * Redness — `(red - max(green, blue)) / 255` — at which correction starts and
 * at which it is total.
 *
 * Skin is already reddish: a fair tone like (235, 190, 170) scores 0.18, and a
 * ruddy one around the eye can reach 0.3. A flash pupil scores 0.6–0.7. The
 * floor sits above skin so the correction cannot bleach the face inside the
 * circle, and the ramp between the two keeps the pupil's edge from becoming a
 * hard disc against the iris.
 */
export const RED_EYE_THRESHOLD = 0.32

export const RED_EYE_FULL = 0.6

/** Pupils are near-black; the surviving green/blue alone would read too bright. */
export const RED_EYE_DARKEN = 0.6
