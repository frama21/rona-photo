import type { DragMode } from "./crop-drag.types"
import type { PointerEvent as ReactPointerEvent, KeyboardEvent as ReactKeyboardEvent } from "react"

export interface CropChromeProps {
  dispW: number
  dispH: number
  /** Crop rect in display px. */
  rx: number
  ry: number
  rw: number
  rh: number
  guideLines: Array<{ x1: number; y1: number; x2: number; y2: number }>
  straightening: boolean
  badge: { x: number; y: number; angle: number } | null
  hintVisible: boolean
  onStartDrag: (mode: DragMode) => (e: ReactPointerEvent) => void
  /** Arrow key on a focused handle (Shift = larger step). */
  onNudge: (mode: Exclude<DragMode, "move">, e: ReactKeyboardEvent) => void
}
