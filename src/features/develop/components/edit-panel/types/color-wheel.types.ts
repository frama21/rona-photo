export interface ColorWheelValue {
  hue: number // 0..360
  sat: number // 0..100
  lum: number // -100..100
}

export interface ColorWheelProps {
  value: ColorWheelValue
  onChange: (v: ColorWheelValue) => void
  onCommit: () => void
  label: string
  className?: string
  /** Wheel diameter in px (default 96). */
  size?: number
  /**
   * Wheel only: no title, luminance slider or number fields. The mobile Grading view names the zone in its
   * header and shows Hue / Saturation / Luminance as full slider rows under the wheel instead.
   */
  bare?: boolean
}
