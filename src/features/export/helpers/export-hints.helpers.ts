import type { ExportCapabilities, ExportProfile } from "@/core/export/types/export-profile.types"
import { resolveExportProfile } from "@/core/export/helpers/export-profile.helpers"

/**
 * Reads the device hints only the main thread has (pointer type, iOS). iOS is detected by feature where possible:
 * WebKit's `GestureEvent` plus touch points (iPadOS reports a Mac user agent), with the user agent as a fallback.
 * @returns The main-thread part of the capabilities.
 */
export function readMainThreadHints(): Pick<ExportCapabilities, "coarsePointer" | "isIOS"> {
  if (typeof navigator === "undefined") return {}
  const coarsePointer = typeof matchMedia === "function" ? matchMedia("(pointer: coarse)").matches : undefined
  const webkitTouch = "GestureEvent" in globalThis && navigator.maxTouchPoints > 1
  const isIOS = webkitTouch || /iP(hone|ad|od)/.test(navigator.userAgent)
  return { coarsePointer, isIOS }
}

/**
 * This device's export limits and delivery, from what the main thread can see (the worker refines the rest).
 * @returns Whether PNG and 16-bit are offered, and whether finished files are shared one by one (touch devices
 * with a share sheet).
 */
export function exportDeviceLimits(): Pick<ExportProfile, "allowPng" | "maxBitDepth"> & { shareFirst: boolean } {
  const hints = readMainThreadHints()
  const nav = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { deviceMemory?: number })
  const profile = resolveExportProfile({ ...hints, deviceMemoryGB: nav?.deviceMemory })
  const touch = hints.coarsePointer === true || hints.isIOS === true
  return {
    allowPng: profile.allowPng,
    maxBitDepth: profile.maxBitDepth,
    shareFirst: touch && typeof nav?.share === "function"
  }
}
