export type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

export interface RedEyeRegion {
  /** Circle center and radius in `img`'s own pixel coordinates. */
  centerX: number
  centerY: number
  radius: number
  feather: number // 0..100
  opacity: number // 0..100
}
