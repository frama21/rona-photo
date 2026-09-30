import { resolveExportProfile } from "@/core/export/helpers/export-profile.helper"
import type { ImportProfile } from "@/shared/services/catalog/types/import-profile.types"

/**
 * The import parameters for this device, from the same device classes as the export pipeline (ADR-0026): a phone,
 * tablet, iOS or a device with unknown / under-8 GB memory is constrained and does one photo at a time, with no
 * background warm-up. Only the numbers differ per device; the pipeline is the same.
 * @returns The profile.
 */
export function importProfile(): ImportProfile {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const coarsePointer = typeof matchMedia === "function" ? matchMedia("(pointer: coarse)").matches : undefined
  const isIOS = /iP(hone|ad|od)/.test(nav.userAgent) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1)
  const { constrained } = resolveExportProfile({
    deviceMemoryGB: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    coarsePointer,
    isIOS
  })
  const cores = nav.hardwareConcurrency || 2
  return { concurrency: constrained || cores < 4 ? 1 : 2, warmUp: !constrained && cores >= 4 }
}
