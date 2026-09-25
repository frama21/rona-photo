/** Save / running-operation status next to the project name (desktop) or the Back button (mobile, UID §8.2). */
import { useEffect, useState } from "react"
import { Check, Loader2, TriangleAlert } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { DbSaveStatus } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import { useT, type MessageKey } from "@/shared/i18n"

const SAVE_STATUS: Record<DbSaveStatus, { labelKey: MessageKey; dotClass: string } | null> = {
  idle: null,
  saving: { labelKey: "shell.save-status.saving", dotClass: "text-status-warning animate-pulse" },
  saved: { labelKey: "shell.save-status.saved", dotClass: "text-status-success" },
  error: { labelKey: "shell.save-status.failed", dotClass: "text-status-error" }
}

/** How long "Saved" stays spelled out on mobile before shrinking to just the check. */
const SAVED_TEXT_MS = 2000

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

  return (
    <>
      {/* Desktop: a dot + label; running operations have their own place in the status bar. */}
      {info && (
        <span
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
        {runningOp ? (
          <span key="op" className="animate-fade-in flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <Loader2 className="size-3.5 shrink-0 animate-spin text-accent" aria-hidden="true" />
            <span className="max-w-32 truncate">{runningOp.label}</span>
            {runningOp.progress >= 0 && (
              <span className="shrink-0 tabular-nums text-foreground">{Math.round(runningOp.progress)}%</span>
            )}
          </span>
        ) : status === "saving" ? (
          <span key="saving" className="animate-fade-in flex items-center gap-1.5 text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            {t("shell.save-status.saving")}
          </span>
        ) : status === "saved" ? (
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
        ) : status === "error" ? (
          <span key="error" className="animate-fade-in flex items-center gap-1 text-status-error">
            <TriangleAlert className="size-3.5" aria-hidden="true" />
            {t("shell.save-status.failed")}
          </span>
        ) : null}
      </span>
    </>
  )
}
