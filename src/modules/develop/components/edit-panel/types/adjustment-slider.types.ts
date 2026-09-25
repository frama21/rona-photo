import type { ParamMeta } from "@/shared/entities/edit-settings/index"
import type { ReactNode } from "react"

export interface AdjustmentSliderProps {
  label: string
  path: string
  meta: ParamMeta
  /** Label used in history entries when it should differ from the row label. */
  historyLabel?: string
  /** Optional gradient painted behind the track (e.g. temp/tint). */
  trackGradient?: string
  /** Optional marker before the label (e.g. the HSL colour swatch). */
  leading?: ReactNode
  /** Shows the stored value in other units (PV2 RAW Temp/Tint: the real Kelvin/tint around As Shot). */
  display?: SliderDisplay
}

/** A monotonic mapping between a stored adjustment and what its row shows and accepts. */
export interface SliderDisplay {
  toDisplay: (stored: number) => number
  fromDisplay: (shown: number) => number
  /** Range of the shown value. */
  min: number
  max: number
}
