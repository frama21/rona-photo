/** Pure geometry of the crop overlay: rect types and how a drag turns into a new rect (aspect lock, clamps, min size). */

import { clampCropRect } from "@/core/render/helpers/crop-math.helpers"
import { clamp } from "@/core/helpers"
import type { CropRect, DragMode } from "@/features/develop/components/viewer/types/crop-drag.types"
import type { Bounds, Edges } from "@/features/develop/components/viewer/types/crop-drag-bounds.types"
import { MIN_SIZE } from "@/features/develop/components/viewer/constants/crop-drag.constants"

/**
 * Moves the dragged sides, each clamped to the image and the minimum size.
 * @param startRect - The rect when the drag began.
 * @param edges - The sides the handle moves.
 * @param dx - Horizontal movement, normalised.
 * @param dy - Vertical movement, normalised.
 * @returns The new side coordinates.
 */
function dragBounds(startRect: CropRect, edges: Edges, dx: number, dy: number): Bounds {
  let x0 = startRect.x
  let x1 = startRect.x + startRect.width
  let y0 = startRect.y
  let y1 = startRect.y + startRect.height

  if (edges.w) x0 = clamp(startRect.x + dx, 0, x1 - MIN_SIZE)
  if (edges.e) x1 = clamp(startRect.x + startRect.width + dx, x0 + MIN_SIZE, 1)
  if (edges.n) y0 = clamp(startRect.y + dy, 0, y1 - MIN_SIZE)
  if (edges.s) y1 = clamp(startRect.y + startRect.height + dy, y0 + MIN_SIZE, 1)
  return { x0, x1, y0, y1 }
}

/**
 * Re-shapes dragged bounds to a locked aspect.
 * @param b - The dragged bounds.
 * @param startRect - The rect when the drag began (edge drags stay centred on it).
 * @param edges - The sides the handle moves.
 * @param aspect - The locked aspect.
 * @param imageAspect - The photo's aspect.
 * @returns The aspect-locked rect (not yet clamped).
 */
function lockAspect(b: Bounds, startRect: CropRect, edges: Edges, aspect: number, imageAspect: number): CropRect {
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

  if ((edges.w || edges.e) && (edges.n || edges.s)) return lockCorner(b, edges, heightFor, widthFor)
  if (edges.n || edges.s) return lockHorizontalEdge(b, startRect, edges, heightFor, widthFor)
  return lockVerticalEdge(b, startRect, edges, heightFor, widthFor)
}

/**
 * Corner drag under an aspect lock: width leads, height follows; re-fit if out of bounds.
 * @param b - The dragged bounds.
 * @param edges - The sides the handle moves.
 * @param heightFor - Aspect-keeping height for a width.
 * @param widthFor - Aspect-keeping width for a height.
 * @returns The aspect-locked rect.
 */
function lockCorner(
  b: Bounds,
  edges: Edges,
  heightFor: (w: number) => number,
  widthFor: (h: number) => number
): CropRect {
  let w = b.x1 - b.x0
  let h = heightFor(w)
  const maxH = edges.n ? b.y1 : 1 - b.y0
  if (h > maxH) {
    h = maxH
    w = widthFor(h)
  }
  return { x: edges.w ? b.x1 - w : b.x0, y: edges.n ? b.y1 - h : b.y0, width: w, height: h }
}

/**
 * Horizontal-edge drag under an aspect lock: derive width, centered on the original rect.
 * @param b - The dragged bounds.
 * @param startRect - The rect when the drag began.
 * @param edges - The sides the handle moves.
 * @param heightFor - Aspect-keeping height for a width.
 * @param widthFor - Aspect-keeping width for a height.
 * @returns The aspect-locked rect.
 */
function lockHorizontalEdge(
  b: Bounds,
  startRect: CropRect,
  edges: Edges,
  heightFor: (w: number) => number,
  widthFor: (h: number) => number
): CropRect {
  let { y0, y1 } = b
  let h = y1 - y0
  let w = widthFor(h)
  if (w > 1) {
    w = 1
    h = heightFor(w)
    ;[y0, y1] = edges.n ? [y1 - h, y1] : [y0, y0 + h]
  }
  const cx = startRect.x + startRect.width / 2
  return { x: clamp(cx - w / 2, 0, 1 - w), y: y0, width: w, height: y1 - y0 }
}

/**
 * Vertical-edge drag under an aspect lock: derive height, centered on the original rect.
 * @param b - The dragged bounds.
 * @param startRect - The rect when the drag began.
 * @param edges - The sides the handle moves.
 * @param heightFor - Aspect-keeping height for a width.
 * @param widthFor - Aspect-keeping width for a height.
 * @returns The aspect-locked rect.
 */
function lockVerticalEdge(
  b: Bounds,
  startRect: CropRect,
  edges: Edges,
  heightFor: (w: number) => number,
  widthFor: (h: number) => number
): CropRect {
  let x = b.x0
  let w = b.x1 - b.x0
  let h = heightFor(w)
  if (h > 1) {
    h = 1
    w = widthFor(h)
    if (edges.w) x = b.x1 - w
  }
  const cy = startRect.y + startRect.height / 2
  return { x, y: clamp(cy - h / 2, 0, 1 - h), width: w, height: h }
}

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
  const edges: Edges = {
    w: mode.includes("w"),
    e: mode.includes("e"),
    n: mode.includes("n"),
    s: mode.includes("s")
  }
  const b = dragBounds(startRect, edges, dx, dy)
  if (aspect) return clampCropRect(lockAspect(b, startRect, edges, aspect, imageAspect))
  return clampCropRect({ x: b.x0, y: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0 })
}
