/**
 * White balance of a PV2 RAW in XMP (ADR-0022). LUMEN stores Temp/Tint as shifts from As Shot (5500 K / 0);
 * Lightroom writes the absolute Kelvin/tint plus `crs:WhiteBalance`. These convert between the two.
 */

import type { EditSettings } from "@/shared/entities/edit-settings"
import { displayKelvin, storedTempForKelvin } from "@/core/color/helpers/raw-color.helper"
import { AS_SHOT_REFERENCE_K } from "@/core/color/constants/raw-color.constant"

/**
 * The crs white-balance values a PV2 RAW writes.
 * @param temp - Stored Temp (5500 = As Shot).
 * @param tint - Stored Tint (0 = As Shot).
 * @param asShot - The file's as-shot white.
 * @returns Temperature (K), Tint and WhiteBalance ("As Shot" or "Custom").
 */
export function pv2WhiteBalanceToCrs(
  temp: number,
  tint: number,
  asShot: { kelvin: number; tint: number }
): { Temperature: number; Tint: number; WhiteBalance: string } {
  return {
    Temperature: displayKelvin(temp, asShot.kelvin),
    Tint: tint + asShot.tint,
    WhiteBalance: temp === AS_SHOT_REFERENCE_K && tint === 0 ? "As Shot" : "Custom"
  }
}

/**
 * Reads a sidecar's white balance back into a PV2 RAW's stored Temp/Tint. "As Shot" wins over any numbers;
 * otherwise an absolute Temperature/Tint is converted to shifts from the file's as-shot white.
 * @param settings - Settings parsed from the sidecar (Temperature/Tint as written).
 * @param whiteBalance - The sidecar's `crs:WhiteBalance`, if any.
 * @param asShot - The file's as-shot white.
 * @returns The stored temp/tint to apply (only the ones the sidecar set).
 */
export function pv2WhiteBalanceFromCrs(
  settings: Partial<EditSettings>,
  whiteBalance: string | undefined,
  asShot: { kelvin: number; tint: number }
): Partial<Pick<EditSettings, "temp" | "tint">> {
  if (whiteBalance === "As Shot") return { temp: AS_SHOT_REFERENCE_K, tint: 0 }
  const out: Partial<Pick<EditSettings, "temp" | "tint">> = {}
  if (settings.temp !== undefined) out.temp = storedTempForKelvin(settings.temp, asShot.kelvin)
  if (settings.tint !== undefined) out.tint = Math.min(Math.max(settings.tint - asShot.tint, -150), 150)
  return out
}
