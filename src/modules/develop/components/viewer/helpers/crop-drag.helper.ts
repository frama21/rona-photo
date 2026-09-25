/** Pure geometry of the crop overlay: rect types and how a drag turns into a new rect (aspect lock, clamps, min size). */
import { clampCropRect } from "@/core/render/helpers/crop-math.helper"
import { clamp } from "@/core/helpers"

export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export type DragMode = "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "e" | "w"

export const MIN_SIZE = 0.02

/**
 * Computes the new rect for a drag, honoring an optional aspect lock.
 * @param mode - Which handle (or the whole rect) is dragged.
 * @param startRect - The rect when the drag began.
 * @param dx - Horizontal movement, normalised.
 * @param dy - Vertical movement, normalised.
 * @param aspect - Locked aspect, or null for free.
 * @param imageAspect - The photo's aspect.
 * @returns The new rect.
 */
export function applyDrag(
  mode: DragMode,
  startRect: CropRect,
  dx: number,
  dy: number,
  aspect: number | null,
  imageAspect: number
): CropRect {
  if (mode === "move") {
    return clampCropRect({ ...startRect, x: startRect.x + dx, y: startRect.y + dy })
  }

  const hasW = mode.includes("w")
  const hasE = mode.includes("e")
  const hasN = mode.includes("n")
  const hasS = mode.includes("s")

  let x0 = startRect.x
  let x1 = startRect.x + startRect.width
  let y0 = startRect.y
  let y1 = startRect.y + startRect.height

  if (hasW) x0 = clamp(startRect.x + dx, 0, x1 - MIN_SIZE)
  if (hasE) x1 = clamp(startRect.x + startRect.width + dx, x0 + MIN_SIZE, 1)
  if (hasN) y0 = clamp(startRect.y + dy, 0, y1 - MIN_SIZE)
  if (hasS) y1 = clamp(startRect.y + startRect.height + dy, y0 + MIN_SIZE, 1)

  let rect: CropRect = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }

  if (aspect) {
    // In normalized space: heightNorm = widthNorm * imageAspect / aspect
    /**
     * Normalised height that keeps the aspect for a width.
     * @param w - Normalised width.
     * @returns The height.
     */
    const heightFor = (w: number) => (w * imageAspect) / aspect
    /**
     * Normalised width that keeps the aspect for a height.
     * @param h - Normalised height.
     * @returns The width.
     */
    const widthFor = (h: number) => (h * aspect) / imageAspect

    if ((hasW || hasE) && (hasN || hasS)) {
      // Corner drag: width leads, height follows; re-fit if out of bounds.
      let w = rect.width
      let h = heightFor(w)
      const maxH = hasN ? y1 : 1 - y0
      if (h > maxH) {
        h = maxH
        w = widthFor(h)
      }
      x0 = hasW ? x1 - w : x0
      x1 = hasW ? x1 : x0 + w
      y0 = hasN ? y1 - h : y0
      y1 = hasN ? y1 : y0 + h
      rect = { x: x0, y: y0, width: w, height: h }
    } else if (hasN || hasS) {
      // Horizontal edge: derive width, centered on the original rect.
      let h = rect.height
      let w = widthFor(h)
      if (w > 1) {
        w = 1
        h = heightFor(w)
        y0 = hasN ? y1 - h : y0
        y1 = hasN ? y1 : y0 + h
      }
      const cx = startRect.x + startRect.width / 2
      rect = { x: clamp(cx - w / 2, 0, 1 - w), y: y0, width: w, height: y1 - y0 }
    } else {
      // Vertical edge: derive height, centered on the original rect.
      let w = rect.width
      let h = heightFor(w)
      if (h > 1) {
        h = 1
        w = widthFor(h)
        x0 = hasW ? x1 - w : x0
      }
      const cy = startRect.y + startRect.height / 2
      rect = { x: x0, y: clamp(cy - h / 2, 0, 1 - h), width: w, height: h }
    }
  }

  return clampCropRect(rect)
}
