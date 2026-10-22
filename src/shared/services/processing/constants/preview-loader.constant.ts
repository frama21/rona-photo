export const MAX_CACHED = 6

/** Linear images kept read ahead for the photos next to the open one (about 20 MB each). */
export const MAX_PREFETCHED = 2

/** Longest the background warm-up waits for an idle slot before going anyway, ms. */
export const WARMUP_IDLE_TIMEOUT_MS = 2000

/** How often the background warm-up looks again while a foreground operation runs, ms. */
export const WARMUP_BUSY_RETRY_MS = 1000

/** RAW linear sources kept on disk per project (16.7 MB each at 1920 px), the most recently used ones (ADR-0033). */
export const LINEAR_CACHE_MAX = 20

/** localStorage key prefix of a project's linear-cache order (least recently used first). */
export const LINEAR_LRU_KEY = "lumen:linear-lru:"
