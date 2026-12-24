import type { LinearImage } from "@/core/color/types"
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

/** What one fit works on: the errors of the two halves of the blocks, and the errors to beat. */
export interface FitInputs {
  /** The tone targets (the preview's histogram). */
  tone: ToneTargets
  /** Mean ΔE2000 on the blocks that train the colour fit. */
  trainError: (match: PhotoMatch | undefined) => number
  /** Mean ΔE2000 on the held-out blocks that judge it. */
  holdError: (match: PhotoMatch | undefined) => number
  /** Mean ΔE2000 on the held-out blocks with the bundled profile. */
  before: number
  /** Histogram distance with the bundled profile. */
  histogramBefore: number
  /** Hands the thread back. */
  tick: () => Promise<void>
}

/** What the fit reads of a linear image. */
export type FitLinear = Pick<LinearImage, "width" | "height" | "data" | "color">

/** One photo-match job: the linear image, and the preview's RGBA8 pixels at the block and the histogram size. */
export interface PhotoFitInput {
  linear: FitLinear
  blocks: Uint8ClampedArray
  fine: Uint8ClampedArray
}

/** The photo-match worker's answer to its one job. */
export type PhotoFitReply =
  { type: "result"; result: PhotoMatchResult | null } | { type: "error"; message: string }

/** One fitted candidate, scored on the held-out blocks. */
export interface FitCandidate {
  match: PhotoMatch
  /** Mean ΔE2000 on the held-out blocks. */
  after: number
  histogramAfter: number
  /** The tone curve came from the histogram alone. */
  histogramTone: boolean
}
