/**
 * Every render pass, by its shader name (GLSL `FRAG_X` / WGSL `MODULE_X`). A tile must be rendered with a halo as
 * wide as the farthest any pass reads *intermediate* pixels from; `haloForPass` gives each pass's reach. A test
 * fails when a shader pass exists that is not listed here, so a new spatial pass cannot ship without a halo.
 */
export const HALO_PASSES = ["GEOMETRY", "ADJUST", "COVERAGE", "MASK", "BLUR", "FINISH", "COPY"] as const

/**
 * Reach of the half-resolution blur in full-resolution pixels: 4 taps × 1.5 half-res texels × 2 per axis (12 px),
 * plus the bilinear footprint of reading the half-res result back at full resolution.
 */
export const BLUR_REACH_PX = 14

/** Extra halo on top of the computed reach (rounding, bilinear edges). */
export const HALO_SAFETY_PX = 2

/** Bilinear footprint added around a tile's source region, in source pixels. */
export const SOURCE_FILTER_PX = 2

/** Tile-boundary samples per edge when mapping a tile back into the source (distortion is not linear). */
export const EDGE_SAMPLES = 16
