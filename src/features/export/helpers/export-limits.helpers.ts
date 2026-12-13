import type { ExportSettings } from "@/shared/entities/preset"
import type { ExportProfile } from "@/core/export/types/export-profile.types"

/**
 * The settings a device actually exports with. On phones/tablets and ≤ 4 GB devices PNG is not offered and output is
 * 8-bit: a saved preset asking for PNG exports as JPEG at quality 100 (the most faithful shareable format; TIFF
 * rarely opens from the share sheet), 16-bit becomes 8-bit. The preset itself is never changed.
 * @param settings - The chosen or preset settings.
 * @param limits - The device's `allowPng` and `maxBitDepth`.
 * @returns The effective settings and whether anything was mapped.
 */
export function effectiveExportSettings(
  settings: ExportSettings,
  limits: Pick<ExportProfile, "allowPng" | "maxBitDepth">
): { settings: ExportSettings; mapped: boolean } {
  let out = settings
  if (!limits.allowPng && out.format === "png") out = { ...out, format: "jpeg", quality: 100, bitDepth: 8 }
  if (limits.maxBitDepth === 8 && (out.bitDepth ?? 8) === 16) out = { ...out, bitDepth: 8 }
  return { settings: out, mapped: out !== settings }
}
