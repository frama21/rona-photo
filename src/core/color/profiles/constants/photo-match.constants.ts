/** Blocks across and down. */
export const GRID_X = 64

export const GRID_Y = 36

/** The JPEG is sampled this many times finer than the grid, then averaged per block in linear light. */
export const SUBSAMPLE = 4

/** The fit must beat the bundled profile by at least this share of its error on held-out blocks, else it is dropped. */
export const MIN_GAIN = 0.08

/** Below this mean ΔE2000 the bundled profile already matches the preview: nothing to gain, nothing is changed. */
export const MIN_ERROR = 0.75

/** Preview and photo must have the same shape within this share, else the preview shows another framing. */
export const MAX_ASPECT_DRIFT = 0.015

/** The finer grid the luma histograms are taken on. */
export const HIST_X = 128

export const HIST_Y = 72

/** Histogram quantiles compared, 2 % to 98 %: the extreme tails are where the JPEG clipped. */
export const QUANTILES = Array.from({ length: 49 }, (_, i) => 0.02 + i * 0.02)

/** Share of the samples, either side of a quantile, averaged into its representative colour. */
export const RANK_WINDOW = 0.005

/** A preview quantile at or beyond these (0-255 luma) is clipped and says nothing about the curve. */
export const CLIP_LOW = 2

export const CLIP_HIGH = 253

/** The histogram's tone is kept unless a block-fitted tone beats it on held-out blocks by more than this share. */
export const TONE_PREFERENCE = 0.05

/** Mean Lab chroma below which the preview is black and white, and above which the RAW clearly is not. */
export const MONO_PREVIEW_CHROMA = 2

export const MONO_RAW_CHROMA = 8

/** How long the photo-match worker may take before the fit moves to the main thread. */
export const PHOTO_FIT_TIMEOUT_MS = 60_000
