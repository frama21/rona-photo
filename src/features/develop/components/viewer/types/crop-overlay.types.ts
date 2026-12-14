import type { DragMode, CropRect } from "./crop-drag.types"

export type Drag =
  | {
      kind: "rect"
      mode: DragMode
      startRect: CropRect
      startX: number
      startY: number
      moved: boolean
    }
  | { kind: "straighten"; startAngle: number; startClientX: number; moved: boolean }

export interface CropOverlayProps {
  dispW: number
  dispH: number
  /** Full (uncropped) image aspect ratio w/h. */
  imageAspect: number
}
