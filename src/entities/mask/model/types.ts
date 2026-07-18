import type { MaskAdjustments } from "@entities/adjustment"

export type MaskKind = "brush" | "linear" | "radial" | "ai-subject" | "ai-sky" | "ai-background"

/**
 * How a mask combines with the group it belongs to. "new" starts a group and
 * owns the adjustments; the others are components that only contribute coverage
 * to the preceding group (add ∪ / subtract ∖ / intersect ∩), à la Lightroom.
 */
export type CombineMode = "new" | "add" | "subtract" | "intersect"

export interface BrushStroke {
  /** Normalized [0,1] points relative to image dimensions. */
  points: Array<{ x: number; y: number }>
  /** Brush diameter normalized to image width. */
  size: number
  feather: number // 0..100
  flow: number // 0..100
  erase: boolean
}

interface MaskBase {
  id: string
  name: string
  kind: MaskKind
  enabled: boolean
  invert: boolean
  /** Overall strength of the mask's adjustments, 0..100. */
  density: number
  /** Mask refinement: dilate (>0) / erode (<0) the mask coverage, −100..100. */
  refineExpand: number
  /** Mask refinement: blur the mask coverage (soften edges), 0..100. */
  refineSmooth: number
  /** How this mask combines with its group (default/absent = "new"). */
  combineMode?: CombineMode
  adjustments: MaskAdjustments
}

export interface BrushMask extends MaskBase {
  kind: "brush"
  strokes: BrushStroke[]
}

export interface LinearMask extends MaskBase {
  kind: "linear"
  /** Normalized gradient line: full effect at (x0,y0) fading to none at (x1,y1). */
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface RadialMask extends MaskBase {
  kind: "radial"
  cx: number // normalized center
  cy: number
  rx: number // normalized radii
  ry: number
  angle: number // degrees
  feather: number // 0..100
}

/** AI masks carry a rasterized bitmap reference (Phase 3); typed now for forward compat. */
export interface AIMask extends MaskBase {
  kind: "ai-subject" | "ai-sky" | "ai-background"
  /** Asset filename of the rasterized mask in project storage. */
  bitmapRef: string | null
}

export type Mask = BrushMask | LinearMask | RadialMask | AIMask
