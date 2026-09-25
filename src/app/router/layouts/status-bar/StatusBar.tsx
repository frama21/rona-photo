/** Bottom status bar (UID §5.2, §13.1). Hidden on mobile. */
import { useMemo } from "react"
import { X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { DbSaveStatus } from "@/app/stores"
import { visibleImages } from "@/shared/services/catalog"
import { storageBackend } from "@/core/storage/services/storage.service"
import { Badge, IconTooltip, Progress } from "@/shared/components/ui"
import { useT, type MessageKey } from "@/shared/i18n"

const SAVE_LABEL: Record<DbSaveStatus, MessageKey> = {
  idle: "shell.save-status.ready",
  saving: "shell.save-status.saving",
  saved: "shell.save-status.saved",
  error: "shell.save-status.failed"
}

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
  const backend = storageBackend()

  return (
    <footer
      className="hidden h-6 shrink-0 items-center gap-4 border-t border-panel-border bg-toolbar px-3 text-xs text-muted-foreground md:flex"
      aria-label={t("shell.status-bar.status-bar")}
    >
      <span>{t("common.photo-count", { count: visibleCount })}</span>
      {selectedCount > 0 && <span>{t("shell.status-bar.selected-count", { count: selectedCount })}</span>}
      {/* Always mounted so aria-live announcements fire when an operation starts */}
      <span role="status" aria-live="polite" className="flex items-center gap-2">
        {runningOp && (
          <>
            <span className="max-w-56 truncate">{runningOp.label}</span>
            {runningOp.progress >= 0 && (
              <Progress value={runningOp.progress} className="w-24" aria-label={runningOp.label} />
            )}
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
        )}
      </span>
      <span className="ml-auto flex items-center gap-2">
        <Badge variant="outline" className="h-4 px-1.5 text-xs font-normal uppercase">
          {backend === "opfs" ? "OPFS" : "IndexedDB"}
        </Badge>
        <span>{t(SAVE_LABEL[dbSaveStatus])}</span>
      </span>
    </footer>
  )
}
