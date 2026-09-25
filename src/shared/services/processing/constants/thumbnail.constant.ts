/** Display sizes a thumbnail is emitted at — always all three per regen, so a */
/** photo edited in Develop (filmstrip 'sm') is also correct in the grid ('md') */
/** and compare ('lg') without a second render (matches the storage ThumbSize   */
/** display subset; 'preview' is the editor source and is never written here).  */
export const DISPLAY_SIZES = [
  { name: "sm", maxDimension: 320 },
  { name: "md", maxDimension: 640 },
  { name: "lg", maxDimension: 1280 }
] as const

/** Render once at the largest display size, then downscale the rest. */
export const CAPTURE_MAX = 1280
