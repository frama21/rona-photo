import type { EditSettings } from "@/shared/entities/edit-settings"
import { outputToSourceUV } from "@/core/export/helpers/tile-geometry.helper"

/** Border samples per side of the output frame. */
const EDGE_STEPS = 16
/** Largest extra zoom ever applied; a frame that needs more is left at this (extreme keystone). */
const MAX_COVER = 6
const EPS = 1e-4

/**
 * Whether every point along the output frame's border reads from inside the source photo.
 * @param settings - The develop settings.
 * @param srcAspect - Full source width / height.
 * @returns True when no border point falls outside the photo.
 */
function covered(settings: EditSettings, srcAspect: number): boolean {
  for (let i = 0; i <= EDGE_STEPS; i++) {
    const t = i / EDGE_STEPS
    for (const [u, v] of [
      [t, 0],
      [t, 1],
      [0, t],
      [1, t]
    ]) {
      const [x, y] = outputToSourceUV(u, v, settings, srcAspect, false)[0]
      if (x < -EPS || x > 1 + EPS || y < -EPS || y > 1 + EPS) return false
    }
  }
  return true
}

/**
 * The extra zoom that keeps the rotated, keystoned or cropped frame filled with photo instead of black: 1 when the
 * frame already sits inside the source, otherwise the smallest factor that makes it so. Off when the crop's
 * "Constrain to image" switch is off.
 * @param settings - The develop settings.
 * @param srcAspect - Full source width / height.
 * @param applyCrop - Whether the crop is part of this render (the crop tool shows the whole photo instead).
 * @returns The factor to multiply the geometry scale by (≥ 1).
 */
export function coverScale(settings: EditSettings, srcAspect: number, applyCrop: boolean): number {
  if (!settings.crop.constrainToImage) return 1
  const base = applyCrop ? settings : { ...settings, crop: { ...settings.crop, enabled: false } }
  /**
   * The settings with the geometry scale multiplied by a trial factor.
   * @param s - The factor.
   * @returns The trial settings.
   */
  const at = (s: number): EditSettings => ({
    ...base,
    geometry: { ...base.geometry, scale: base.geometry.scale * s }
  })
  if (covered(at(1), srcAspect)) return 1
  if (!covered(at(MAX_COVER), srcAspect)) return MAX_COVER
  let lo = 1
  let hi = MAX_COVER
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (covered(at(mid), srcAspect)) hi = mid
    else lo = mid
  }
  return hi
}

/**
 * The settings with the covering zoom folded into the geometry scale, for code that maps output to source.
 * @param settings - The develop settings.
 * @param srcAspect - Full source width / height.
 * @param applyCrop - Whether the crop is part of this render.
 * @returns The same settings object when no extra zoom is needed.
 */
export function withCoverScale(settings: EditSettings, srcAspect: number, applyCrop: boolean): EditSettings {
  const s = coverScale(settings, srcAspect, applyCrop)
  return s === 1
    ? settings
    : { ...settings, geometry: { ...settings.geometry, scale: settings.geometry.scale * s } }
}
