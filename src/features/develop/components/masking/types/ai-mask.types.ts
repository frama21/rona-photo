import type { AIMask } from "@/shared/entities/masks/index"

export interface Detection {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface GeneratedMask {
  mask: AIMask
  bitmap: ImageBitmap
}
