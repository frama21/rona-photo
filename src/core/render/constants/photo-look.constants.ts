/**
 * Version of the colour match to the camera preview (ADR-0032). A photo tried at a lower version is fitted once more:
 * 1 = after a reset, preset or sync could drop the match (fixed 2026-10-22), so photos that lost it get it back.
 */
export const PHOTO_MATCH_VERSION = 1

/** History step of a photo turned black and white because its camera shot it so. Stored project data, English. */
export const MONOCHROME_FROM_CAMERA = "Monochrome (from camera)" // i18n-ignore: history names are stored project data
