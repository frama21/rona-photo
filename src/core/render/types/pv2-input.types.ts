import type { Mat3 } from "@/core/color/types/raw-color.types"

/** Uniform inputs of the ADJUST prologue (see `pv2AdjustInputs`). */
export interface Pv2AdjustInputs {
  /** 1 when the source is PV2 linear camera RGB. */
  linear: 0 | 1
  /** Camera RGB → linear Rec.2020, row-major. */
  camToWork: Mat3
  /** Linear Rec.2020 → linear sRGB, row-major. */
  workToOut: Mat3
  /** EV added to the user's Exposure (the baseline exposure). */
  exposureOffset: number
}
