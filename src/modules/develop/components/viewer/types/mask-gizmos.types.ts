import type { Point, LinearTarget, RadialTarget } from "./mask-geometry.types"

export interface MaskGizmosProps {
  dispW: number
  dispH: number
  /** Display px width/height of the FULL image (uncropped). */
  fullDispW: number
  fullDispH: number
  /** Pointer client coords → full-image normalized coords. */
  toImage: (clientX: number, clientY: number) => Point
  /** Full-image normalized coords → display px inside the canvas box. */
  toDisplay: (p: Point) => Point
}

export type Drag =
  | { kind: "brush" }
  | { kind: "linear"; target: LinearTarget; maskId: string; moved: boolean }
  | { kind: "radial"; target: RadialTarget; maskId: string; moved: boolean }
