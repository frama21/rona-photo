/** Photos added to the project per flush at most: the first flush is one photo, so the grid starts filling at once. */
export const FLUSH_MAX = 8

/**
 * Bits of the 64-bit average hash that may differ for "Don't import suspected duplicates" to still call it the same photo
 * (a re-encode, a resize, the camera's JPEG against the file's own). Kept tight: an 8x8 hash cannot tell a burst frame
 * from its neighbour, and a skipped file is not imported (ADR-0028).
 */
export const NEAR_DUPLICATE_MAX_BITS = 2

/** Why an import was aborted when its project is being left: it then ends at once and adds nothing more. */
export const IMPORT_LEFT = "project left"

/** The flags a sidecar may set. */
export const SIDECAR_FLAGS: ReadonlySet<string> = new Set(["pick", "reject", "none"])

/** Why an original was not erased: the browser refused. */
export const DELETE_REFUSED = "delete-refused"
