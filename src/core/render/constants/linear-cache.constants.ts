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

/** Key prefix of a project's linear-cache file sizes (id to bytes). */
export const LINEAR_SIZE_KEY = "rona:linear-size:"

/** Key prefix of a project's linear-cache order (least recently used first). */
export const LINEAR_LRU_KEY = "rona:linear-lru:"
