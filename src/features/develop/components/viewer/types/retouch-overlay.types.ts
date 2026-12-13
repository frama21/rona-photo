import type { RetouchSpot } from "@/shared/entities/edit-settings/index"

export interface Point {
  x: number
  y: number
}

export interface RetouchOverlayProps {
  dispW: number
  dispH: number
  /** Display px width of the FULL image (uncropped). */
  fullDispW: number
  /** Display px height of the FULL image (uncropped). */
  fullDispH: number
  toImage: (clientX: number, clientY: number) => Point
  toDisplay: (p: Point) => Point
}

export type Drag = { spotId: string; which: "dst" | "src"; mode: RetouchSpot["mode"] }
