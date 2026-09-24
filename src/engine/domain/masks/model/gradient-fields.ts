/**
 * Numeric and keyboard editing of the gradient masks (SRS-CTL-012, WCAG 2.5.7): the same parameters the gizmo drags,
 * as plain numbers. Values are percentages of the image (position, size) and degrees, so they mean the same at any
 * zoom. `aspect` is the image width / height, needed because normalised x and y are not the same length.
 */
import type { LinearMask, RadialMask } from "./types"

/**
 * Limits a value to a range.
 * @param v - The value.
 * @param lo - Lower bound.
 * @param hi - Upper bound.
 * @returns The clamped value.
 */
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const RAD = Math.PI / 180

export type LinearField = "x" | "y" | "angle" | "length"
export type RadialField = "x" | "y" | "rx" | "ry"

type LinearPoints = Pick<LinearMask, "x0" | "y0" | "x1" | "y1">

/**
 * The gradient as start point (% of the image), direction (° clockwise from →) and length (% of the image height).
 * @param mask - The gradient's endpoints (normalised).
 * @param aspect - Image width divided by height.
 * @returns The editable fields.
 */
export function linearFields(mask: LinearPoints, aspect: number): Record<LinearField, number> {
  const dx = (mask.x1 - mask.x0) * aspect
  const dy = mask.y1 - mask.y0
  return {
    x: mask.x0 * 100,
    y: mask.y0 * 100,
    angle: Math.atan2(dy, dx) / RAD,
    length: Math.hypot(dx, dy) * 100
  }
}

/**
 * Sets one field and returns the new endpoints. Moving x/y carries the whole gradient; angle/length turn or stretch it.
 * @param mask - The gradient's endpoints.
 * @param field - The field to change.
 * @param value - The new value.
 * @param aspect - Image width divided by height.
 * @returns The new endpoints.
 */
export function setLinearField(
  mask: LinearPoints,
  field: LinearField,
  value: number,
  aspect: number
): LinearPoints {
  if (!Number.isFinite(value) || aspect <= 0) return mask
  const f = linearFields(mask, aspect)
  if (field === "x" || field === "y") {
    const start = clamp(value / 100, 0, 1)
    if (field === "x") return { ...mask, x0: start, x1: mask.x1 + (start - mask.x0) }
    return { ...mask, y0: start, y1: mask.y1 + (start - mask.y0) }
  }
  const angle = field === "angle" ? value : f.angle
  const length = Math.max(0.1, field === "length" ? value : f.length) / 100
  return {
    ...mask,
    x1: mask.x0 + (Math.cos(angle * RAD) * length) / aspect,
    y1: mask.y0 + Math.sin(angle * RAD) * length
  }
}

export const MIN_RADIUS_PCT = 0.5

/**
 * The radial mask's centre and radii as percentages of the image.
 * @param mask - The radial mask.
 * @returns The editable fields.
 */
export function radialFields(mask: Pick<RadialMask, "cx" | "cy" | "rx" | "ry">): Record<RadialField, number> {
  return { x: mask.cx * 100, y: mask.cy * 100, rx: mask.rx * 100, ry: mask.ry * 100 }
}

/**
 * Sets one radial field (centre position or radius, in % of the image); returns the changed keys.
 * @param field - The field to change.
 * @param value - The new value in % (non-finite values are ignored).
 * @returns The mask properties to update.
 */
export function setRadialField(
  field: RadialField,
  value: number
): Partial<Pick<RadialMask, "cx" | "cy" | "rx" | "ry">> {
  if (!Number.isFinite(value)) return {}
  if (field === "x") return { cx: clamp(value / 100, 0, 1) }
  if (field === "y") return { cy: clamp(value / 100, 0, 1) }
  const r = clamp(value, MIN_RADIUS_PCT, 100) / 100
  return field === "rx" ? { rx: r } : { ry: r }
}

export type MaskPatch = Partial<
  Pick<LinearMask, "x0" | "y0" | "x1" | "y1"> & Pick<RadialMask, "cx" | "cy" | "rx" | "ry">
>

export type MaskHandle = "start" | "end" | "center" | "rx" | "ry"

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
}

/**
 * An arrow key on a focused gizmo handle: 1 display px (10 with Shift). Points and the centre move that way; a radius
 * handle grows with → / ↓ and shrinks with ← / ↑. `disp` is the full image's display size in px. null for other keys.
 * @param mask - The linear or radial mask.
 * @param handle - The focused handle.
 * @param key - The KeyboardEvent key.
 * @param shift - Whether Shift is held.
 * @param disp - The image's display size.
 * @returns The mask properties to update, or null.
 */
export function nudgeMaskHandle(
  mask: LinearMask | RadialMask,
  handle: MaskHandle,
  key: string,
  shift: boolean,
  disp: { width: number; height: number }
): MaskPatch | null {
  const dir = ARROWS[key]
  if (!dir || disp.width <= 0 || disp.height <= 0) return null
  const step = shift ? 10 : 1
  const dx = (dir[0] * step) / disp.width
  const dy = (dir[1] * step) / disp.height
  if (mask.kind === "linear") {
    if (handle === "start") return { x0: clamp(mask.x0 + dx, 0, 1), y0: clamp(mask.y0 + dy, 0, 1) }
    if (handle === "end") return { x1: mask.x1 + dx, y1: mask.y1 + dy }
    return null
  }
  if (handle === "center") return { cx: clamp(mask.cx + dx, 0, 1), cy: clamp(mask.cy + dy, 0, 1) }
  const min = MIN_RADIUS_PCT / 100
  if (handle === "rx") return { rx: clamp(mask.rx + dx, min, 1) }
  if (handle === "ry") return { ry: clamp(mask.ry + dy, min, 1) }
  return null
}
