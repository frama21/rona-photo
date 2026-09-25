/**
 * Keyboard and numeric editing of clone/heal/red-eye spots (SRS-CTL-013, WCAG 2.5.7): the same moves the rings allow
 * with a drag. Values are percentages of the image; the source is edited as an offset from the destination.
 */
import type { RetouchSpot } from "@/shared/entities/edit-settings"
import { clamp } from "@/core/helpers"

export type SpotField = "x" | "y" | "offsetX" | "offsetY"
export type SpotRing = "dst" | "src"

/**
 * A spot's position, source offset and radius as percentages of the image.
 * @param spot - The retouch spot.
 * @returns The editable fields.
 */
export function spotFields(spot: RetouchSpot): Record<SpotField, number> {
  return {
    x: spot.dstX * 100,
    y: spot.dstY * 100,
    offsetX: (spot.srcX - spot.dstX) * 100,
    offsetY: (spot.srcY - spot.dstY) * 100
  }
}

type SpotPatch = Partial<Pick<RetouchSpot, "dstX" | "dstY" | "srcX" | "srcY">>

/**
 * Sets one field: x/y move the destination (the source stays put, as when dragging the solid ring); offsets move the source.
 * @param spot - The retouch spot.
 * @param field - The field.
 * @param value - The new value in %.
 * @returns The spot properties to update.
 */
export function setSpotField(spot: RetouchSpot, field: SpotField, value: number): SpotPatch {
  if (!Number.isFinite(value)) return {}
  const v = value / 100
  if (field === "x") return { dstX: clamp(v, 0, 1) }
  if (field === "y") return { dstY: clamp(v, 0, 1) }
  if (field === "offsetX") return { srcX: clamp(spot.dstX + v, 0, 1) }
  return { srcY: clamp(spot.dstY + v, 0, 1) }
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
}

/**
 * An arrow key on a focused ring moves it 1 display px (10 with Shift). null for other keys, or a source on a red-eye spot.
 * @param spot - The retouch spot.
 * @param ring - Destination or source ring.
 * @param key - The KeyboardEvent key.
 * @param shift - Whether Shift is held.
 * @param disp - The photo's display size.
 * @returns The spot properties to update, or null.
 */
export function nudgeSpot(
  spot: RetouchSpot,
  ring: SpotRing,
  key: string,
  shift: boolean,
  disp: { width: number; height: number }
): SpotPatch | null {
  const dir = ARROWS[key]
  if (!dir || disp.width <= 0 || disp.height <= 0) return null
  if (ring === "src" && spot.mode === "redeye") return null
  const step = shift ? 10 : 1
  const dx = (dir[0] * step) / disp.width
  const dy = (dir[1] * step) / disp.height
  return ring === "dst"
    ? { dstX: clamp(spot.dstX + dx, 0, 1), dstY: clamp(spot.dstY + dy, 0, 1) }
    : { srcX: clamp(spot.srcX + dx, 0, 1), srcY: clamp(spot.srcY + dy, 0, 1) }
}
