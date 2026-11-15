/** Bottom status bar (UID §5.2, §13.1; design guide StatusBar). Hidden on mobile. */

import { useEffect, useMemo } from "react"
import { Check, X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { visibleImages } from "@/shared/services/catalog"
import { IconTooltip, Spinner, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/**
 * Activity at the left (the only place for the save state and running work on a desktop: a check and "Saved" when
 * idle, a spinner and the message while busy), the counts at the right. A failed save is a toast, not a status here.
 */
export function StatusBar() {
  const t = useT()

  const images = useAppStore(s => s.catalog.images)
  const filter = useAppStore(s => s.catalog.filter)
  const sort = useAppStore(s => s.catalog.sort)
  const collections = useAppStore(s => s.catalog.collections)
  const smartCollections = useAppStore(s => s.catalog.smartCollections)
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)
  const operations = useAppStore(s => s.status.operations)
  const cancelOperation = useAppStore(s => s.status.cancelOperation)
  const dbSaveStatus = useAppStore(s => s.status.dbSaveStatus)

  const visibleCount = useMemo(
    () => visibleImages(images, filter, sort, collections, smartCollections).length,
    [images, filter, sort, collections, smartCollections]
  )

  const runningOp = operations.find(op => op.state === "running")

  useEffect(() => {
    if (dbSaveStatus === "error") toast({ type: "error", title: t("shell.save-status.failed") })
  }, [dbSaveStatus, t])

  return (
    <footer
      className="hidden h-6 shrink-0 items-center gap-4 border-t border-panel-border bg-toolbar px-3 text-xs text-muted-foreground md:flex"
      aria-label={t("shell.status-bar.status-bar")}
    >
      {/* Always mounted so aria-live announcements fire when the state changes */}
      <span role="status" aria-live="polite" className="flex items-center gap-2">
        {runningOp ? (
          <>
            <Spinner />
            <span className="max-w-72 truncate">{runningOp.label}</span>
            {runningOp.progress >= 0 && <span className="tabular-nums">{Math.round(runningOp.progress)}%</span>}
            {runningOp.cancellable && (
              <IconTooltip label={t("common.cancel")}>
                <button
                  type="button"
                  onClick={() => cancelOperation(runningOp.id)}
                  aria-label={t("shell.status-bar.cancel-operation", { operation: runningOp.label })}
                  className="flex size-4 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </IconTooltip>
            )}
          </>
        ) : dbSaveStatus === "saving" ? (
          <>
            <Spinner />
            <span>{t("shell.save-status.saving")}</span>
          </>
        ) : (
          <>
            <Check className="size-3.5 text-status-success" aria-hidden="true" />
            <span>{t("shell.save-status.saved")}</span>
          </>
        )}
      </span>
      <span className="ml-auto flex items-center gap-4 tabular-nums">
        <span>{t("common.photo-count", { count: visibleCount })}</span>
        {selectedCount > 0 && <span>{t("shell.status-bar.selected-count", { count: selectedCount })}</span>}
      </span>
    </footer>
  )
}
