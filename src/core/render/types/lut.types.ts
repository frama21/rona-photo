export interface ParsedLUT {
  size: number
  /** RGB8 data laid out [b][g][r] to match sampler3D(v.rgb) lookups. */
  data: Uint8Array
  title?: string
}
