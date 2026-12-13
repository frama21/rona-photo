export const MAX_CACHED = 6

/** Linear images kept read ahead for the photos next to the open one (about 20 MB each). */
export const MAX_PREFETCHED = 2

/** Longest the background warm-up waits for an idle slot before going anyway, ms. */
export const WARMUP_IDLE_TIMEOUT_MS = 2000

/** How often the background warm-up looks again while a foreground operation runs, ms. */
export const WARMUP_BUSY_RETRY_MS = 1000

/**
 * RAW linear sources kept on disk per project when the browser cannot tell its storage quota: the old count limit
 * (ADR-0033). Otherwise the byte budget below applies (ADR-0050).
 */
export const LINEAR_CACHE_MAX = 20

/** The linear cache never takes more than this many bytes per project (ADR-0050). */
export const LINEAR_CACHE_MAX_BYTES = 2 * 1024 * 1024 * 1024

/** The linear cache never takes more than this share of the browser's storage quota (ADR-0050). */
export const LINEAR_CACHE_QUOTA_SHARE = 0.1

/** What a cached linear source is counted as until its real size is known (the old, larger codec's file at 1920 px). */
export const LINEAR_CACHE_UNKNOWN_BYTES = 17_000_000

/** localStorage key prefix of a project's linear-cache file sizes (id to bytes). */
export const LINEAR_SIZE_KEY = "rona:linear-size:"

/** localStorage key prefix of a project's linear-cache order (least recently used first). */
export const LINEAR_LRU_KEY = "rona:linear-lru:"
