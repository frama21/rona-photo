import {
  CONSTRAINED_BAND,
  CONSTRAINED_BUDGET,
  CONSTRAINED_TILE,
  FALLBACK_TEXTURE_SIZE,
  IOS_MAX_CANVAS_AREA,
  STANDARD_BAND,
  STANDARD_BUDGET,
  STANDARD_MIN_MEMORY_GB,
  STANDARD_TILE,
  LIMITED_MAX_MEMORY_GB
} from "@/core/export/constants/export-profile.constants"
import type { ExportBackend, ExportCapabilities, ExportProfile } from "@/core/export/types/export-profile.types"

/**
 * Picks the export pipeline's parameters for a device. Only the numbers differ per device; the pipeline is the same.
 * Unknown memory, a touch-first device or iOS counts as constrained for the memory parameters (tile, band, budget).
 * The user-visible limits (8-bit only, no PNG) apply only to phones/tablets and devices known to have ≤ 4 GB: a
 * desktop browser that hides `deviceMemory` (Firefox, Safari) keeps PNG and 16-bit, just with smaller tiles.
 * @param caps - What is known about the device.
 * @returns The export profile.
 */
export function resolveExportProfile(caps: ExportCapabilities): ExportProfile {
  const constrained =
    caps.isIOS === true ||
    caps.coarsePointer === true ||
    caps.deviceMemoryGB === undefined ||
    caps.deviceMemoryGB < STANDARD_MIN_MEMORY_GB

  const mobile = caps.isIOS === true || caps.coarsePointer === true
  const limited = mobile || (caps.deviceMemoryGB !== undefined && caps.deviceMemoryGB <= LIMITED_MAX_MEMORY_GB)

  const backends: ExportBackend[] = []
  if (caps.webgpu) backends.push("webgpu")
  if (caps.workerWebgl2 && caps.webgl2) backends.push("webgl2")
  backends.push("cpu")

  // The smallest limit of any backend we might fall back to, so a mid-photo fallback never needs a bigger tile.
  const limits = [
    caps.webgpu?.maxTextureDimension2D,
    caps.webgl2?.maxTextureSize,
    caps.webgl2?.maxRenderbufferSize
  ]
  const known = limits.filter((v): v is number => typeof v === "number" && v > 0)
  let maxTextureSize = known.length ? Math.min(...known) : FALLBACK_TEXTURE_SIZE
  if (caps.isIOS) maxTextureSize = Math.min(maxTextureSize, Math.floor(Math.sqrt(IOS_MAX_CANVAS_AREA)))

  const wanted = constrained ? CONSTRAINED_TILE : STANDARD_TILE
  // Leave room for the halo on both sides.
  const tileSize = Math.max(64, Math.min(wanted, maxTextureSize - 256))

  return {
    constrained,
    backends,
    tileSize,
    bandHeight: constrained ? CONSTRAINED_BAND : STANDARD_BAND,
    memoryBudgetBytes: constrained ? CONSTRAINED_BUDGET : STANDARD_BUDGET,
    maxBitDepth: limited ? 8 : 16,
    allowPng: !limited,
    maxTextureSize,
    maxCanvasArea: caps.isIOS ? IOS_MAX_CANVAS_AREA : maxTextureSize * maxTextureSize
  }
}
