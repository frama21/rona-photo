export interface ChannelFlags {
  r: boolean
  g: boolean
  b: boolean
}

export interface HistogramData {
  r: Uint32Array
  g: Uint32Array
  b: Uint32Array
  luma: Uint32Array
  maxCount: number
  clippedShadows: boolean
  clippedHighlights: boolean
  /** Same clipping check as `clippedShadows`, broken out per channel (e.g. a pure-red clip lights only `r`). */
  clippedShadowsChannels: ChannelFlags
  /** Same clipping check as `clippedHighlights`, broken out per channel. */
  clippedHighlightsChannels: ChannelFlags
}

export type TonalRange = "shadows" | "midtones" | "highlights"

export interface HistogramSummary {
  clippedShadows: boolean
  clippedHighlights: boolean
  /** Where most of the luminance falls (thirds of 0…255); null for an empty histogram. */
  dominant: TonalRange | null
}
