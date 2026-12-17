/** Bottom status bar (UID §5.2, §13.1; design guide StatusBar). Hidden on mobile. */

import { useEffect } from "react"
import { Check, TriangleAlert, X } from "lucide-react"
import { useAppStore, type DbSaveStatus } from "@/app/stores"
import { visibleImages } from "@/shared/services/catalog"
import { storageBackend } from "@/core/storage/services"
import { Badge, IconTooltip, Spinner, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { SAVE_LABEL } from "./constants"

/**
 * The save state while no job runs: a spinner and "Saving…", else an icon (failed or saved) and the label.
 * @param props - `status`: the database save status.
 * @returns The state, inside the status line.
 */
function SaveState({ status }: Readonly<{ status: DbSaveStatus }>) {
  const t = useT()
  if (status === "saving")
    return (
      <>
        <Spinner />
        <span>{t("shell.save-status.saving")}</span>
      </>
    )
  let icon = null
  if (status === "error") icon = <TriangleAlert className="size-3.5 text-status-error" aria-hidden="true" />
  else if (status === "saved") icon = <Check className="size-3.5 text-status-success" aria-hidden="true" />
  return (
    <>
      {icon}
      <span className={status === "error" ? "text-status-error" : undefined}>{t(SAVE_LABEL[status])}</span>
    </>
  )
}

/**
 * Activity at the left (the only place for the save state and running work on a desktop: a check and "Saved" when
 * idle, a spinner and the message while busy), the counts at the right. A failed save is a toast, not a status here.
 */
export function StatusBar() {
  const t = useT()

  // The count, not the list: a slider drag rewrites the photo's record on every tick, and the bar only re-renders when
  // the number changes.
  const visibleCount = useAppStore(
    s =>
      visibleImages(
        s.catalog.images,
        s.catalog.filter,
        s.catalog.sort,
        s.catalog.collections,
        s.catalog.smartCollections
      ).length
  )
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)
  const operations = useAppStore(s => s.status.operations)
  const cancelOperation = useAppStore(s => s.status.cancelOperation)
  const dbSaveStatus = useAppStore(s => s.status.dbSaveStatus)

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
        ) : (
          <SaveState status={dbSaveStatus} />
        )}
      </span>
      <span className="ml-auto flex items-center gap-4 tabular-nums">
        <Badge variant="outline" className="h-4 px-1.5 text-xs font-normal">
          {storageBackend() === "opfs" ? "OPFS" : "IndexedDB"}
        </Badge>
        <span>{t("common.photo-count", { count: visibleCount })}</span>
        {selectedCount > 0 && <span>{t("shell.status-bar.selected-count", { count: selectedCount })}</span>}
      </span>
    </footer>
  )
}
