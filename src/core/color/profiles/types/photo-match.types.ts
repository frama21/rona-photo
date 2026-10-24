import type { PhotoMatch } from "@/shared/entities/edit-settings/index"

export type Lab = [number, number, number]

/** The parameters the fit moves: curve (3), saturation, then two sectors of (centre, width, shift, saturation). */
export type Params = number[]

/** The preview's luma histogram as quantiles, each paired with the RAW colour found at the same rank. */
export interface ToneTargets {
  /** Working-space colour at each kept quantile (the RAW samples of that brightness rank, averaged). */
  work: Array<[number, number, number]>
  /** The preview's luma at each kept quantile, 0-255. */
  luma: number[]
}

/** What a fit found. */
export interface PhotoMatchResult {
  /** The refinement of the default profile; null for a black-and-white preview whose tone the bundled curve already has. */
  match: PhotoMatch | null
  /** The camera rendered the preview in black and white: the RAW should follow. */
  monochrome: boolean
  /** Mean ΔE2000 to the preview on held-out blocks: with the bundled profile, and with the match. */
  before: number
  after: number
  /** Mean luma-quantile difference (0-255) to the preview: with the bundled profile, and with the match. */
  histogramBefore: number
  histogramAfter: number
}
