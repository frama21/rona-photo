/**
 * Keyboard and numeric editing of the crop rect (SRS-CTL-011, WCAG 2.5.7): pure geometry, shared by the focusable
 * handles and the numeric fields, so both go through the same clamps and aspect lock as dragging.
 */

import { clampCropRect } from "@/core/render/helpers/crop-math.helpers"
import { applyDrag } from "./crop-drag.helpers"
import type { CropRect, DragMode } from "@/features/develop/components/viewer/types/crop-drag.types"
import type { SourceSize, CropField } from "@/features/develop/components/viewer/types/crop-keys.types"
import { ARROWS } from "@/features/develop/components/viewer/constants/crop-keys.constants"

/**
 * A handle nudged by an arrow key moves its edge (or corner) that way: ArrowRight on the east handle grows the crop,
 * on the west handle shrinks it. 1 display px per press, 10 with Shift. null for a key that is not an arrow.
 * @param mode - The focused handle.
 * @param rect - The crop rect.
 * @param key - The KeyboardEvent key.
 * @param shift - Whether Shift is held.
 * @param disp - The photo's display size.
 * @param aspect - Locked aspect, or null.
 * @param imageAspect - The photo's aspect.
 * @returns The new rect, or null.
 */
export function nudgeCropHandle(
  mode: DragMode,
  rect: CropRect,
  key: string,
  shift: boolean,
  disp: { width: number; height: number },
  aspect: number | null,
  imageAspect: number
): CropRect | null {
  const dir = ARROWS[key]
  if (!dir) return null
  const step = shift ? 10 : 1
  const dx = disp.width > 0 ? (dir[0] * step) / disp.width : 0
  const dy = disp.height > 0 ? (dir[1] * step) / disp.height : 0
  return applyDrag(mode, rect, dx, dy, aspect, imageAspect)
}

/**
 * The crop rect in source pixels — what the numeric fields show.
 * @param rect - The normalised crop rect.
 * @param source - The photo's size in pixels.
 * @returns x, y, width and height in pixels.
 */
export function cropInPixels(rect: CropRect, source: SourceSize): Record<CropField, number> {
  return {
    x: Math.round(rect.x * source.width),
    y: Math.round(rect.y * source.height),
    width: Math.max(1, Math.round(rect.width * source.width)),
    height: Math.max(1, Math.round(rect.height * source.height))
  }
}

/**
 * Sets one numeric field (source pixels). Position moves the rect; size resizes it from the top-left corner, and with
 * an aspect lock the other dimension follows. The result is clamped into the image like any other edit.
 * @param rect - The crop rect.
 * @param field - The field.
 * @param px - The value in pixels.
 * @param source - The photo's size in pixels.
 * @param aspect - Locked aspect, or null.
 * @returns The new rect.
 */
export function setCropField(
  rect: CropRect,
  field: CropField,
  px: number,
  source: SourceSize,
  aspect: number | null
): CropRect {
  if (!Number.isFinite(px) || source.width <= 0 || source.height <= 0) return rect
  const imageAspect = source.width / source.height
  if (field === "x") return clampCropRect({ ...rect, x: px / source.width })
  if (field === "y") return clampCropRect({ ...rect, y: px / source.height })

  let width = field === "width" ? px / source.width : rect.width
  let height = field === "height" ? px / source.height : rect.height
  if (aspect) {
    if (field === "width") height = (width * imageAspect) / aspect
    else width = (height * aspect) / imageAspect
    // Too big for the frame: shrink both, keeping the ratio.
    const over = Math.max(width, height, 1)
    if (over > 1) {
      width /= over
      height /= over
    }
  }
  return clampCropRect({ ...rect, width, height })
}
