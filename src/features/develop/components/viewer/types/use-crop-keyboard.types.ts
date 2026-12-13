import type { CropRect } from "./crop-drag.types"

/** The crop as it was when the tool was entered — Escape restores it. */
export interface CropSnapshot {
  rect: CropRect
  angle: number
  enabled: boolean
}
