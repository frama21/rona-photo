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
}
