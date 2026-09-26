import type { ExportCapabilities } from "@/core/export/types/export-profile.types"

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
