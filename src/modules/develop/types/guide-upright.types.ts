/** One drawn guide line, normalised to the displayed (uncropped) image, tagged by its axis. */
export interface Segment {
  x1: number
  y1: number
  x2: number
  y2: number
  axis: "vertical" | "horizontal"
}

/** The guides drawn with Guided Upright, shared by the overlay and its toolbar. */
export interface GuideUprightState {
  segments: Segment[]
  setSegments: (next: Segment[]) => void
}
