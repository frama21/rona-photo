/** Save / running-operation status next to the project name (desktop) or the Back button (mobile, UID §8.2). */

import { useEffect, useState } from "react"
import { Check, Loader2, TriangleAlert } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import { SAVE_STATUS, SAVED_TEXT_MS } from "./constants/save-status-indicator.constant"

export function SaveStatusIndicator() {
  const t = useT()
  const status = useAppStore(s => s.status.dbSaveStatus)
  const runningOp = useAppStore(s => s.status.operations.find(op => op.state === "running"))
  const info = SAVE_STATUS[status]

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
          <Loader2 className="size-3.5 shrink-0 animate-spin text-accent" aria-hidden="true" />
          <span className="max-w-32 truncate">{runningOp.label}</span>
          {runningOp.progress >= 0 && (
            <span className="shrink-0 tabular-nums text-foreground">{Math.round(runningOp.progress)}%</span>
          )}
        </span>
      )
    }
    if (status === "saving") {
      return (
        <span key="saving" className="animate-fade-in flex items-center gap-1.5 text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          {t("shell.save-status.saving")}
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
          {t("shell.save-status.failed")}
        </span>
      )
    }
    return null
  }

  return (
    <>
      {/* Desktop: a dot + label; running operations have their own place in the status bar. */}
      {info && (
        <span // NOSONAR: e2e/visual tests select [role="status"]; <output> drops the attribute they match
          className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex"
          role="status"
          aria-label={t(info.labelKey)}
        >
          <span aria-hidden="true" className={cn("text-[8px] leading-none", info.dotClass)}>
            ●
          </span>
          <span>{t(info.labelKey)}</span>
        </span>
      )}
      {/* Mobile has no status bar: a running operation (export, import, AI) wins, then the save state. */}
      <span className="flex min-w-0 items-center text-xs md:hidden" role="status" aria-live="polite">
        {mobileStatus()}
      </span>
    </>
  )
}
