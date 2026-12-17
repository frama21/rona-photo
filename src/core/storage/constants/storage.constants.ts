/**
 * Cap on live object URLs. Scrolling a large catalog resolves a URL — pinning
 * its decoded Blob in memory — for every thumbnail; with no bound, resident
 * memory grows until the project is switched (releaseUrls). We LRU-evict past
 * this cap so memory stays bounded regardless of catalog size. The cap sits far
 * above the count a virtualized grid + filmstrip ever mount at once (~100), so
 * an evicted URL is always off-screen and re-minted on scroll-back if needed;
 * a shared key (grid + filmstrip + compare on the same asset) is unaffected.
 */
export const MAX_URL_CACHE = 1200

/**
 * Catalogs beyond this size are sharded into image chunks so a rating change
 * on a 10k-image project doesn't rewrite one 20MB JSON file (PRD Phase 4
 * stress target). Unchanged chunks are skipped via a content cache.
 */
export const SHARD_THRESHOLD = 1000

export const SHARD_SIZE = 500

export const IMAGES_SHARDED_MARKER = "__rona_sharded__"

/** Prefix of the key-value entry that changes with every write of a project database kept in IndexedDB. */
export const DB_VERSION_KEY = "db-version:"
