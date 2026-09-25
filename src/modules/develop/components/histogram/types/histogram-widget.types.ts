import { DRAG_ZONES } from "@/modules/develop/components/histogram/constants/histogram-widget.constant"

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
