export interface Point {
  x: number
  y: number
}

export type LinearTarget = "p0" | "p1" | "new"

export type RadialTarget = "move" | "rx" | "ry" | "rotate" | "new"
