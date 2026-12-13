/** Tunable numbers of full-resolution zoom tiles in Develop (ADR-0051). */

/** Edge of one zoom tile in output pixels (before the halo). */
export const ZOOM_TILE_PX = 512

/** Tiles beyond the viewport that are rendered too, as a fraction of a tile, so a small pan finds them ready. */
export const ZOOM_TILE_MARGIN = 0.5

/** Upper bound on the tiles of one request (a 5K display at 2x needs about 40). */
export const ZOOM_MAX_TILES = 64

/** Budget of the main thread's tile LRU, in bytes (RGBA8). */
export const ZOOM_TILE_BUDGET_BYTES = 64 * 1024 * 1024

/** Pan / zoom settle time before tiles are requested, and the wait after the last edit. */
export const ZOOM_DEBOUNCE_MS = 150

/** Zoom (screen px per preview px) above which the preview is upscaled and tiles are wanted. */
export const ZOOM_TILES_FROM = 1.0001

/** A phone only gets full-resolution zoom up to this many megapixels (rounded, so a 24.2 MP sensor counts as 24). */
export const PHONE_MAX_MEGAPIXELS = 24

/** A phone only gets full-resolution zoom with at least this much `navigator.deviceMemory` (GB). */
export const PHONE_MIN_DEVICE_MEMORY_GB = 6
