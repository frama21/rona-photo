export const MAX_CACHED = 6

/** Linear images kept read ahead for the photos next to the open one (about 20 MB each). */
export const MAX_PREFETCHED = 2

/** Longest the background warm-up waits for an idle slot before going anyway, ms. */
export const WARMUP_IDLE_TIMEOUT_MS = 2000

/** How often the background warm-up looks again while a foreground operation runs, ms. */
export const WARMUP_BUSY_RETRY_MS = 1000
