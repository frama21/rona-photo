/** Crop geometry helpers shared by the crop tool UI and renderers (PRD L3.7). */
import { clamp } from "@engine/util"
import type { CropAspect, CropGuide, EditSettings } from "@engine/domain/edit-settings"

export const ASPECT_PRESETS: Array<{ value: CropAspect; label: string }> = [
  { value: "free", label: "Free" },
  { value: "original", label: "Original" },
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
  { value: "5:4", label: "5:4" },
  { value: "2:3", label: "2:3" },
  { value: "3:2", label: "3:2" },
  { value: "16:9", label: "16:9" },
  { value: "9:16", label: "9:16" },
  { value: "21:9", label: "21:9" },
  { value: "1:2.39", label: "1:2.39" }
]

const PHI_MINOR = 0.381966 // 1/φ² — the short side of the golden section
const GRID_DIVISIONS = 4

export const CROP_GUIDES: Array<{ value: CropGuide; label: string }> = [
  { value: "thirds", label: "Rule of Thirds" },
  { value: "golden", label: "Golden Ratio" },
  { value: "diagonal", label: "Diagonal" },
  { value: "triangle", label: "Triangle" },
  { value: "grid", label: "Grid" },
  { value: "center", label: "Center Cross" }
]

export interface GuideLine {
  x1: number
  y1: number
  x2: number
  y2: number
}

/**
 * Composition guide lines for a crop rect `w`×`h` px, in the rect's own
 * coordinates (PRD §4.4.7 "Rule of thirds, golden ratio, diagonal, triangle,
 * grid, center cross"). Pure geometry so it can be unit-tested away from the
 * DOM; the overlay just draws whatever comes back.
 * @param kind - The guide to draw.
 * @param w - Crop width in pixels.
 * @param h - Crop height in pixels.
 * @returns The guide's line segments.
 */
export function cropGuideLines(kind: CropGuide, w: number, h: number): GuideLine[] {
  if (w <= 0 || h <= 0) return []

  /**
   * Vertical lines at fractions of the width.
   * @param fractions - Positions, 0-1.
   * @returns The lines.
   */
  const verticals = (fractions: number[]): GuideLine[] =>
    fractions.map(f => ({ x1: f * w, y1: 0, x2: f * w, y2: h }))
  /**
   * Horizontal lines at fractions of the height.
   * @param fractions - Positions, 0-1.
   * @returns The lines.
   */
  const horizontals = (fractions: number[]): GuideLine[] =>
    fractions.map(f => ({ x1: 0, y1: f * h, x2: w, y2: f * h }))

  switch (kind) {
    case "thirds":
      return [...verticals([1 / 3, 2 / 3]), ...horizontals([1 / 3, 2 / 3])]

    case "golden":
      return [...verticals([PHI_MINOR, 1 - PHI_MINOR]), ...horizontals([PHI_MINOR, 1 - PHI_MINOR])]

    case "diagonal": {
      // The diagonal method: 45° lines inward from every corner. They run at a
      // true 45° in pixels, so each stops after the rect's shorter side.
      const s = Math.min(w, h)
      return [
        { x1: 0, y1: 0, x2: s, y2: s },
        { x1: w, y1: 0, x2: w - s, y2: s },
        { x1: 0, y1: h, x2: s, y2: h - s },
        { x1: w, y1: h, x2: w - s, y2: h - s }
      ]
    }

    case "triangle": {
      // Corner-to-corner diagonal plus a perpendicular dropped onto it from
      // each of the two remaining corners (the "golden triangle").
      const denom = w * w + h * h
      return [
        { x1: 0, y1: 0, x2: w, y2: h },
        { x1: w, y1: 0, x2: (w * w * w) / denom, y2: (w * w * h) / denom },
        { x1: 0, y1: h, x2: (w * h * h) / denom, y2: (h * h * h) / denom }
      ]
    }

    case "grid": {
      const fractions = Array.from({ length: GRID_DIVISIONS - 1 }, (_, i) => (i + 1) / GRID_DIVISIONS)
      return [...verticals(fractions), ...horizontals(fractions)]
    }

    case "center":
      return [...verticals([0.5]), ...horizontals([0.5])]
  }
}

/**
 * Numeric aspect (w/h) for an aspect setting, or null for free.
 * @param aspect - The aspect setting.
 * @param customRatio - Width and height of a custom ratio.
 * @param imageAspect - The photo's own aspect (for `original`).
 * @returns Width divided by height, or null.
 */
export function aspectValue(
  aspect: CropAspect,
  customRatio: [number, number],
  imageAspect: number
): number | null {
  switch (aspect) {
    case "free":
      return null
    case "original":
      return imageAspect
    case "custom":
      return customRatio[1] === 0 ? null : customRatio[0] / customRatio[1]
    default: {
      const [w, h] = aspect.split(":").map(Number)
      return w / h
    }
  }
}

/**
 * Output pixel dimensions after crop for a given source size.
 * The crop rect is normalized to the (quarter-turned) source image.
 * @param srcWidth - Source width in pixels.
 * @param srcHeight - Source height in pixels.
 * @param settings - The develop settings (crop, quarter turns).
 * @param applyCrop - Whether to apply the crop.
 * @returns The output width and height.
 */
export function croppedDimensions(
  srcWidth: number,
  srcHeight: number,
  settings: EditSettings,
  applyCrop: boolean
): { width: number; height: number } {
  const turned = settings.geometry.rotate90 === 90 || settings.geometry.rotate90 === 270
  const effWidth = turned ? srcHeight : srcWidth
  const effHeight = turned ? srcWidth : srcHeight
  if (!applyCrop || !settings.crop.enabled) {
    return { width: effWidth, height: effHeight }
  }
  const { rect } = settings.crop
  return {
    width: Math.max(1, Math.round(effWidth * rect.width)),
    height: Math.max(1, Math.round(effHeight * rect.height))
  }
}

/**
 * Rotates a normalized crop rect 90° so it keeps selecting the same visual
 * content after a hard quarter-turn of the whole frame. `direction` is +1 for
 * clockwise (Rotate Right), -1 for counter-clockwise (Rotate Left) — derived
 * from the point mapping (x,y) -> (1-y,x) for CW (verified against all four
 * corners of the unit square), and its inverse for CCW.
 * @param rect - The normalised crop rect.
 * @param direction - +1 clockwise, -1 counter-clockwise.
 * @returns The rotated rect.
 */
export function rotateCropRect90(
  rect: { x: number; y: number; width: number; height: number },
  direction: 1 | -1
): { x: number; y: number; width: number; height: number } {
  const rotated =
    direction === 1
      ? { x: 1 - rect.y - rect.height, y: rect.x, width: rect.height, height: rect.width }
      : { x: rect.y, y: 1 - rect.x - rect.width, width: rect.height, height: rect.width }
  return clampCropRect(rotated)
}

/**
 * Clamps a crop rect to [0,1] bounds, preserving size where possible.
 * @param rect - The normalised crop rect.
 * @returns The clamped rect.
 */
export function clampCropRect(rect: { x: number; y: number; width: number; height: number }): {
  x: number
  y: number
  width: number
  height: number
} {
  const width = clamp(rect.width, 0.02, 1)
  const height = clamp(rect.height, 0.02, 1)
  return {
    x: clamp(rect.x, 0, 1 - width),
    y: clamp(rect.y, 0, 1 - height),
    width,
    height
  }
}

/**
 * Centers a rect with the given aspect (w/h) inside the unit square of image aspect.
 * @param targetAspect - The crop's aspect.
 * @param imageAspect - The photo's aspect.
 * @returns The largest centred rect with that aspect.
 */
export function centeredCropRect(
  targetAspect: number,
  imageAspect: number
): { x: number; y: number; width: number; height: number } {
  let width = 1
  let height = 1
  if (targetAspect > imageAspect) {
    // wider than image → full width, reduced height
    height = imageAspect / targetAspect
  } else {
    width = targetAspect / imageAspect
  }
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height }
}
