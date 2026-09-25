/**
 * UTIF lays the pixel strip at a fixed offset; the header+IFD must fit under it.
 * Roomy enough for the baseline metadata tags (ImageDescription/Copyright can be
 * long) — a few spare KB is nothing against a multi-MB 16-bit image.
 */
export const STRIP_OFFSET = 4096
