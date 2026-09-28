/** Tunable numbers of the tiled export pipeline (ADR-0026). All sizes in pixels or bytes. */

/** Constrained devices (mobile/tablet, ≤ 4 GB, or unknown memory). */
export const CONSTRAINED_TILE = 512
export const CONSTRAINED_BAND = 128
export const CONSTRAINED_BUDGET = 150 * 1024 * 1024

/** Standard devices (desktop with ≥ 8 GB). */
export const STANDARD_TILE = 2048
export const STANDARD_BAND = 256
export const STANDARD_BUDGET = 512 * 1024 * 1024

/** Floors the preflight may shrink to before giving up. */
export const MIN_TILE = 256
export const MIN_BAND = 32

/** Device memory (GB) at or below which PNG and 16-bit are hidden even on a desktop. */
export const LIMITED_MAX_MEMORY_GB = 4

/** Device memory (GB) at or above which a non-touch device is "standard". */
export const STANDARD_MIN_MEMORY_GB = 8

/** Safari's canvas area limit (4096²), applied to every iOS allocation. */
export const IOS_MAX_CANVAS_AREA = 16_777_216

/** Texture edge assumed when the GPU reports nothing (WebGL2 guarantees 2048; low-end devices report 4096). */
export const FALLBACK_TEXTURE_SIZE = 4096

/** Edge of one block in the source tile cache. */
export const SOURCE_TILE = 1024

/** Full-size RGBA16F render targets alive during one tile's pass graph (3 ping-pong + 2 mask coverage). */
export const LIVE_FLOAT_TARGETS = 5

/** Bytes per pixel of an RGBA16F target. */
export const FLOAT_TARGET_BPP = 8

/** Fixed encoder working set (libjpeg-turbo state, Huffman tables, output chunk). */
export const ENCODER_FIXED_BYTES = 4 * 1024 * 1024

/** Rows the JPEG encoder buffers for one MCU row at 4:2:0. */
export const JPEG_MCU_ROWS = 16
