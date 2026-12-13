/** Save / running-operation status in the phone top bar (UID §8.2); on a desktop it lives at the left of the status bar. */

import { useEffect, useState } from "react"
import { Check, TriangleAlert } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helpers"
import { Spinner } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { SAVED_TEXT_MS } from "./constants/save-status-indicator.constants"

export function SaveStatusIndicator() {
  const t = useT()
  const status = useAppStore(s => s.status.dbSaveStatus)
  const runningOp = useAppStore(s => s.status.operations.find(op => op.state === "running"))

  const [savedTextVisible, setSavedTextVisible] = useState(false)
  useEffect(() => {
    if (status !== "saved") return
    setSavedTextVisible(true)
    const timer = window.setTimeout(() => setSavedTextVisible(false), SAVED_TEXT_MS)
    return () => window.clearTimeout(timer)
  }, [status])

  /**
   * The mobile status: a running operation wins, then the save state.
   * @returns The status content, or null when there is nothing to show.
   */
  function mobileStatus() {
    if (runningOp) {
      return (
        <span key="op" className="animate-fade-in flex min-w-0 items-center gap-1.5 text-muted-foreground">
          <Spinner />
          <span className="sr-only">{runningOp.label}</span>
          {runningOp.progress >= 0 && (
            <span className="sr-only shrink-0 tabular-nums text-foreground min-[480px]:not-sr-only">
              {Math.round(runningOp.progress)}%
            </span>
          )}
        </span>
      )
    }
    if (status === "saving") {
      return (
        <span key="saving" className="animate-fade-in flex items-center gap-1.5 text-muted-foreground">
          <Spinner />
          <span className="sr-only min-[480px]:not-sr-only">{t("shell.save-status.saving")}</span>
        </span>
      )
    }
    if (status === "saved") {
      return (
        <span key="saved" className="animate-fade-in flex items-center gap-1 text-status-success">
          <Check className="size-3.5" aria-hidden="true" />
          <span
            className={cn(
              "overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-(--dur-slow) ease-out",
              "max-[479px]:sr-only",
              savedTextVisible ? "max-w-20 opacity-100" : "max-w-0 opacity-0"
            )}
          >
            {t("shell.save-status.saved")}
          </span>
        </span>
      )
    }
    if (status === "error") {
      return (
        <span key="error" className="animate-fade-in flex items-center gap-1 text-status-error">
          <TriangleAlert className="size-3.5" aria-hidden="true" />
          <span className="sr-only min-[480px]:not-sr-only">{t("shell.save-status.failed")}</span>
        </span>
      )
    }
    return null
  }

  return (
    <>
      {/* Mobile has no status bar: a running operation (export, import, AI) wins, then the save state. */}
      {/* A fixed-width slot: the state changing (a spinner, a check, "Saved" sliding in) never moves the buttons beside it
          (design guide TopBar). Icon only on a narrow phone; a wider one has room for the short word or percentage. */}
      <span
        className="flex w-6 shrink-0 items-center justify-center overflow-hidden text-xs min-[480px]:w-24 min-[480px]:justify-end min-[480px]:pr-1 md:hidden"
        role="status"
        aria-live="polite"
      >
        {mobileStatus()}
      </span>
    </>
  )
}
