export type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

export interface RedEyeRegion {
  /** Circle center and radius in `img`'s own pixel coordinates. */
  centerX: number
  centerY: number
  radius: number
  feather: number // 0..100
  opacity: number // 0..100
}

/** RGBA pixels with 4 values per pixel: an ImageData, or a float block of a linear RAW. */
export interface PixelBlock {
  data: { [index: number]: number; readonly length: number }
  width: number
  height: number
}

/** Where a retouched region sits in the full image: its offset, and the full image size spots are relative to. */
export interface RetouchFrame {
  x: number
  y: number
  width: number
  height: number
}

/** Where a heal/clone patch goes, in region pixels. */
export interface PatchPlacement {
  dx0: number
  dy0: number
  size: number
  radius: number
}

/** Between a half-float source's own values and the display sRGB bytes the red-eye thresholds are tuned in. */
export interface RedEyeCodec {
  toByte(r: number, g: number, b: number): [number, number, number]
  fromByte(r: number, g: number, b: number): [number, number, number]
}
