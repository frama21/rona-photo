import { resolveExportProfile } from "@/core/export/helpers/export-profile.helper"
import type { ImportProfile } from "@/shared/services/catalog/types/import-profile.types"
import type { ConnectionHints } from "@/shared/types/device.types"
import { isBatteryLow } from "@/shared/services/battery.service"

/**
 * The import parameters for this device, from the same device classes as the export pipeline (ADR-0026): a phone,
 * tablet, iOS or a device with unknown / under-8 GB memory is constrained and does one photo at a time. Data Saver and
 * a low battery do the same. Only the numbers differ per device; the pipeline is the same. No device decodes the RAWs
 * of an import in the background any more: a RAW is decoded when it is opened (ADR-0033).
 * @param batteryLow - Whether the battery is low and not charging.
 * @returns The profile.
 */
export function importProfile(batteryLow = isBatteryLow()): ImportProfile {
  const nav = navigator as Navigator & { deviceMemory?: number } & ConnectionHints
  const coarsePointer = typeof matchMedia === "function" ? matchMedia("(pointer: coarse)").matches : undefined
  const isIOS = /iP(hone|ad|od)/.test(nav.userAgent) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1)
  const { constrained } = resolveExportProfile({
    deviceMemoryGB: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    coarsePointer,
    isIOS
  })
  const cores = nav.hardwareConcurrency || 2
  const frugal = constrained || nav.connection?.saveData === true || batteryLow
  return { concurrency: frugal || cores < 4 ? 1 : 2 }
}
