export interface GuideLine {
  /** Endpoints in normalized image space [0,1], y DOWN (screen convention). */
  x1: number
  y1: number
  x2: number
  y2: number
  /** Which real-world axis the user intends this line to lie on. */
  axis: "vertical" | "horizontal"
}

export interface Pt {
  x: number
  y: number
}

export interface GuidedUprightResult {
  vertical: number // -100..100 → geometry.vertical
  horizontal: number // -100..100 → geometry.horizontal
  /** A vanishing point fell inside the frame or a value clamped — result is approximate. */
  clamped: boolean
}
