import { DRAG_ZONES } from "@/features/develop/components/histogram/constants/histogram-widget.constants"

export interface Point {
  x: number
  y: number
}

export interface HistogramDrag {
  zone: (typeof DRAG_ZONES)[number]
  startX: number
  startValue: number
  width: number
  moved: boolean
}
