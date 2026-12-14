export const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])

/**
 * Texture unit reserved for uploads. Uploading binds a texture to the ACTIVE
 * unit — doing that on unit 0/1 mid-pass would silently kick out the source
 * texture (this exact bug once turned the whole viewer black when the brush
 * mask texture uploaded during passMask).
 */
export const SCRATCH_UNIT = 7

/** CombineMode → shader integer code (anything else, i.e. "replace", is 0). */
export const COMBINE_CODES: Readonly<Record<string, number>> = { add: 1, subtract: 2, intersect: 3 }
