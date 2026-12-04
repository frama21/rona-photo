/** Sharpening as the finish pass takes it: the user's term and the output-sharpening term (ADR-0049). */
export interface SharpenTerms {
  /** User amount (merged with output sharpening at scale 1), 0..1.5. */
  amount: number
  /** User radius in output pixels, already scaled. */
  radius: number
  /** Output-sharpening amount (0 when merged or absent). */
  outAmount: number
  /** Output-sharpening radius in output pixels (never scaled). */
  outRadius: number
}

/** What an export tile renderer needs, per photo, to scale the detail parameters (ADR-0049). */
export interface TileDetail {
  /** Output sharpening in percent (its own term; its radius is never scaled). */
  outputSharpen: number
  /** Long edge of the uncropped original; defaults to the decoded source's. */
  fullLongEdge?: number
}
