import { errorMessage } from "@/core/helpers/error-message.helpers"
import { t } from "@/shared/i18n"
import { toast } from "@/shared/components/ui"
import { recordError } from "@/shared/services/error-log.service"
import { TOAST_EVERY_MS } from "../constants/runtime-errors.constants"

/**
 * Whether an uncaught error is noise rather than a failure: a cancelled job (`AbortError`) or the browser's benign
 * "ResizeObserver loop" notice.
 * @param reason - The thrown value or the event's message.
 * @returns True when it should be ignored.
 */
export function isIgnorableError(reason: unknown): boolean {
  if (reason instanceof DOMException && reason.name === "AbortError") return true
  if (reason instanceof Error && reason.name === "AbortError") return true
  return /ResizeObserver loop/.test(errorMessage(reason))
}

/**
 * Makes uncaught errors and unhandled promise rejections visible: logged for "Copy diagnostics" and, rate-limited,
 * shown as a toast, instead of failing silently in the console.
 * @returns A function that removes the listeners.
 */
export function watchRuntimeErrors(): () => void {
  let lastToast = -Infinity
  /**
   * Logs the failure and toasts it unless one was shown a moment ago.
   * @param reason - The thrown value.
   * @returns Nothing.
   */
  const report = (reason: unknown) => {
    if (isIgnorableError(reason)) return
    const now = Date.now()
    if (now - lastToast < TOAST_EVERY_MS) return recordError(errorMessage(reason))
    lastToast = now
    toast({
      type: "error",
      title: t("app.error-boundary.something-went-wrong"),
      description: errorMessage(reason)
    })
  }
  /**
   * An uncaught error.
   * @param e - The event.
   * @returns Nothing.
   */
  const onError = (e: ErrorEvent) => void report(e.error ?? e.message)
  /**
   * A promise rejected with nobody listening.
   * @param e - The event.
   * @returns Nothing.
   */
  const onRejection = (e: PromiseRejectionEvent) => void report(e.reason)
  window.addEventListener("error", onError)
  window.addEventListener("unhandledrejection", onRejection)
  return () => {
    window.removeEventListener("error", onError)
    window.removeEventListener("unhandledrejection", onRejection)
  }
}
