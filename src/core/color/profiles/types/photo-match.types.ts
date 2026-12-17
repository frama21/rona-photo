import type { PhotoMatch } from "@/core/entities/edit-settings"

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

/** What one fit works on: the blocks, the split between fitting and judging them, and the errors to beat. */
export interface FitInputs {
  /** Working-space colour per block. */
  work: Float64Array
  /** The preview's colour per block, in Lab. */
  target: Lab[]
  /** The tone targets (the preview's histogram). */
  tone: ToneTargets
  /** Blocks that train the colour fit. */
  train: number[]
  /** Blocks that judge it. */
  hold: number[]
  /** Mean ΔE2000 on the held-out blocks with the bundled profile. */
  before: number
  /** Histogram distance with the bundled profile. */
  histogramBefore: number
  /** Hands the main thread back. */
  tick: () => Promise<void>
}

/** One fitted candidate, scored on the held-out blocks. */
export interface FitCandidate {
  match: PhotoMatch
  /** Mean ΔE2000 on the held-out blocks. */
  after: number
  histogramAfter: number
  /** The tone curve came from the histogram alone. */
  histogramTone: boolean
}
