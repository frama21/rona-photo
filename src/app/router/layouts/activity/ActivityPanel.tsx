/**
 * What the app is doing right now (import, rebuilding previews, preparing photos), on every screen size: one card per
 * running job with its stage checklist, a progress bar, what is happening now, and a cancel. The status bar (desktop)
 * and the navbar (mobile) only have room for one line; this says what the steps are and why they take a while.
 */

import { useMemo, useState } from "react"
import { AlertTriangle, Check, ChevronDown, ChevronUp, Circle, Loader2, X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { Operation } from "@/app/stores/types/stores.types"
import { Progress, IconTooltip } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"

/**
 * A job that failed: stays until the user dismisses it, so a failure is never silent.
 * @param props - The failed operation.
 * @returns The card.
 */
function FailedCard({ op }: Readonly<{ op: Operation }>) {
  const t = useT()
  const dismissOperation = useAppStore(s => s.status.dismissOperation)
  // "Detecting subject…" describes work in progress; "Detecting subject… failed" reads wrong.
  const title = t("shell.activity.failed", { operation: op.label.replace(/[….]+$/, "") })
  return (
    <section
      role="alert"
      aria-label={title}
      className="pointer-events-auto flex items-start gap-2 rounded-md border border-status-error/50 bg-panel p-3 text-xs shadow-lg"
    >
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-status-error" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground">{title}</p>
        {op.error && <p className="mt-0.5 break-words text-muted-foreground">{op.error}</p>}
      </div>
      <IconTooltip label={t("shell.activity.dismiss")}>
        <button
          type="button"
          onClick={() => dismissOperation(op.id)}
          aria-label={t("shell.activity.dismiss")}
          className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </IconTooltip>
    </section>
  )
}

/**
 * One running job.
 * @param props - The operation.
 * @returns The card.
 */
function ActivityCard({ op }: Readonly<{ op: Operation }>) {
  const t = useT()
  const cancelOperation = useAppStore(s => s.status.cancelOperation)
  const [open, setOpen] = useState(true)
  const steps = op.steps ?? []
  const current = steps[op.stepIndex ?? 0]
  return (
    <section
      aria-label={op.label}
      className="pointer-events-auto flex flex-col gap-2 rounded-md border border-panel-border bg-panel p-3 text-xs shadow-lg"
    >
      <div className="flex items-start gap-2">
        <Loader2
          className="mt-0.5 size-3.5 shrink-0 animate-spin text-accent-strong motion-reduce:animate-none"
          aria-hidden="true"
        />
        <p className="min-w-0 flex-1 font-medium text-foreground">{op.label}</p>
        <IconTooltip label={open ? t("shell.activity.hide-details") : t("shell.activity.show-details")}>
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            aria-label={open ? t("shell.activity.hide-details") : t("shell.activity.show-details")}
            className="flex size-6 shrink-0 items-center pointer-coarse:size-11 justify-center rounded-sm text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {open ? (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="size-3.5" aria-hidden="true" />
            )}
          </button>
        </IconTooltip>
        {op.cancellable && (
          <IconTooltip label={t("common.cancel")}>
            <button
              type="button"
              onClick={() => cancelOperation(op.id)}
              aria-label={t("shell.status-bar.cancel-operation", { operation: op.label })}
              className="flex size-6 shrink-0 items-center pointer-coarse:size-11 justify-center rounded-sm text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </IconTooltip>
        )}
      </div>
      {op.progress >= 0 && (
        <div className="flex items-center gap-2">
          <Progress value={op.progress} aria-label={op.label} />
          <span className="w-8 shrink-0 text-right tabular-nums text-muted-foreground">
            {Math.round(op.progress)}%
          </span>
        </div>
      )}
      {open && (
        <>
          {steps.length > 1 && (
            <ol className="flex flex-col gap-1">
              {steps.map((step, i) => {
                const at = op.stepIndex ?? 0
                return (
                  <li
                    key={step}
                    aria-current={i === at ? "step" : undefined}
                    className={cn(
                      "flex items-center gap-1.5",
                      i < at ? "text-status-success" : i === at ? "text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {i < at ? (
                      <Check className="size-3.5 shrink-0" aria-hidden="true" />
                    ) : i === at ? (
                      <Loader2
                        className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle className="size-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{step}</span>
                  </li>
                )
              })}
            </ol>
          )}
          {op.detail && <p className="text-muted-foreground">{op.detail}</p>}
        </>
      )}
      {/* Announces the stage (not every progress tick) to screen readers. */}
      <span className="sr-only" role="status" aria-live="polite">
        {current ?? op.label}
      </span>
    </section>
  )
}

/**
 * The floating list of running and failed jobs: bottom-right above the desktop status bar, full width above the bottom edge on a
 * phone. Renders nothing when nothing runs or failed.
 * @returns The panel, or null.
 */
export function ActivityPanel() {
  const t = useT()
  const operations = useAppStore(s => s.status.operations)
  const shown = useMemo(
    () => operations.filter(op => op.state === "running" || op.state === "error"),
    [operations]
  )
  if (shown.length === 0) return null
  return (
    <div
      role="region"
      aria-label={t("shell.activity.title")}
      className="pointer-events-none fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-(--z-sheet) flex flex-col gap-2 md:inset-x-auto md:right-4 md:bottom-9 md:w-80"
    >
      {shown.map(op =>
        op.state === "error" ? <FailedCard key={op.id} op={op} /> : <ActivityCard key={op.id} op={op} />
      )}
    </div>
  )
}
