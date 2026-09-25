/**
 * Match Total Exposures (PRD FR-PRE-003): "Auto-match exposure across images
 * based on metering."
 *
 * Two frames of the same scene shot at different settings — say the light
 * dropped and you opened up a stop — land at different brightnesses even with
 * identical develop settings. This reads what each camera actually metered and
 * offsets the Exposure slider so every photo ends up as bright as the source.
 */
import type { ExifData } from "@/shared/entities/image-record"

/** Exposure slider bounds (PRD §4.4.1 "-5.00..+5.00 EV"). */
const EXPOSURE_MIN = -5
const EXPOSURE_MAX = 5

/**
 * How much light the sensor received, in stops. Larger = brighter frame.
 *
 * Brightness rises with shutter time and ISO, and falls with the square of the
 * f-number, so `log2(t · ISO / N²)` orders any two frames correctly. The scale
 * has no absolute zero, but only differences between frames are ever used.
 * @param exif - The photo's EXIF.
 * @returns log2 of the exposure, or null when shutter, aperture or ISO is missing.
 */
export function meteredBrightness(exif: ExifData): number | null {
  const { shutter, aperture, iso } = exif
  if (!shutter || !aperture || !iso) return null
  if (shutter <= 0 || aperture <= 0 || iso <= 0) return null
  return Math.log2((shutter * iso) / (aperture * aperture))
}

/**
 * The Exposure value that makes `target` as bright as `source`, or null when
 * either photo lacks the EXIF to be metered. Clamped to the slider's range —
 * a two-second frame next to a 1/8000 one cannot be matched in ten stops, and
 * silently exceeding the range would make the slider lie about the render.
 * @param source - The reference photo's EXIF and Exposure setting.
 * @param target - The photo to match.
 * @returns The Exposure value for the target, or null.
 */
export function matchedExposure(
  source: { exif: ExifData; exposure: number },
  target: { exif: ExifData }
): number | null {
  const sourceBrightness = meteredBrightness(source.exif)
  const targetBrightness = meteredBrightness(target.exif)
  if (sourceBrightness === null || targetBrightness === null) return null
  const matched = source.exposure + (sourceBrightness - targetBrightness)
  return Math.min(EXPOSURE_MAX, Math.max(EXPOSURE_MIN, matched))
}
