export const FLAGS: ReadonlySet<string> = new Set(["pick", "reject", "none"])

/** Files that must be done before the time left is worth showing (the first ones are not representative). */
export const ETA_MIN_DONE = 3

/** Photos added to the store per flush at most: the first flush is one photo, so the grid starts filling at once. */
export const FLUSH_MAX = 8
