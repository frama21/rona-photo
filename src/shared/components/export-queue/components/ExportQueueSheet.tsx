import { useRef } from "react"
import { AlertTriangle, Check, RotateCw, Share2, X } from "lucide-react"
import { Button, Progress, IconTooltip } from "@/shared/components/ui"
import { announce } from "@/shared/components/a11y"
import { useT } from "@/shared/i18n"
import { cn } from "@/shared/helpers/cn.helpers"
import { useExportQueueStore } from "../stores/export-queue.store"
import {
  cancelExportQueue,
  deliverExport,
  dismissExportQueue,
  retryExportQueue
} from "../services/export-queue.service"

/**
 * The mobile export queue (ADR-0026): batch progress with cancel, every finished photo with its own Share button,
 * one "Share next" button to walk through them, and the photos that failed with their reason. The share sheet needs
 * a tap per file, so photos are rendered in the background and delivered here one by one.
 * @returns The sheet, or nothing when no batch is active.
 */
export function ExportQueueSheet() {
  const t = useT()
  const q = useExportQueueStore()
  const nextRef = useRef<HTMLButtonElement>(null)
  const doneRef = useRef<HTMLButtonElement>(null)
  if (!q.active) return null
  const pending = q.ready.filter(r => !r.delivered)

  /**
   * Shares (or downloads) one file, then moves focus to the next action.
   * @param id - The ready file.
   * @param fileName - Its name, for the announcement.
   */
  const deliver = async (id: string, fileName: string) => {
    const outcome = await deliverExport(id)
    if (outcome !== "cancelled") announce(t("common.export-queue.delivered", { name: fileName }))
    requestAnimationFrame(() => (nextRef.current ?? doneRef.current)?.focus())
  }

  return (
    <section
      aria-labelledby="export-queue-title"
      className={cn(
        "fixed inset-x-0 bottom-0 z-(--z-sheet) flex max-h-[70dvh] flex-col gap-3 border-t border-panel-border bg-popover p-4 text-popover-foreground shadow-lg",
        "pb-[calc(1rem+env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-8 md:right-4 md:w-96 md:rounded-lg md:border md:pb-4"
      )}
    >
      <div className="flex items-center gap-2">
        <h2 id="export-queue-title" className="flex-1 text-sm font-medium">
          {q.running ? t("common.export-queue.title-running") : t("common.export-queue.title-done")}
        </h2>
        {q.running ? (
          <Button variant="text" size="small" onClick={cancelExportQueue}>
            {t("common.cancel")}
          </Button>
        ) : (
          <IconTooltip label={t("common.export-queue.dismiss")}>
            <Button
              variant="text"
              size="small"
              ref={doneRef}
              onClick={dismissExportQueue}
              label={t("common.export-queue.dismiss")}
              icon={<X aria-hidden="true" />}
            />
          </IconTooltip>
        )}
      </div>

      {q.running && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground" aria-live="off">
            {q.label}
          </p>
          <Progress value={q.progress} aria-label={q.label} />
        </div>
      )}

      {pending.length > 0 && (
        <Button
          variant="flat"
          color="accent"
          size="small"
          ref={nextRef}
          onClick={() => void deliver(pending[0].id, pending[0].fileName)}
        >
          <Share2 aria-hidden="true" />
          {t("common.export-queue.share-next", { count: pending.length })}
        </Button>
      )}

      {q.retryable && !q.running && q.failed.length > 0 && (
        <Button variant="outlined" size="small" onClick={retryExportQueue}>
          <RotateCw aria-hidden="true" />
          {t("common.export-queue.retry-failed")}
        </Button>
      )}

      {q.storageTight && q.usageMB !== null && (
        <p className="text-xs text-muted-foreground">
          {t("common.export-queue.storage-tight", { mb: q.usageMB })}
        </p>
      )}

      {(q.ready.length > 0 || q.failed.length > 0) && (
        <ul
          className="-mx-1 flex min-h-0 flex-col gap-1 overflow-y-auto px-1"
          aria-label={t("common.export-queue.files")}
        >
          {q.ready.map(r => (
            <li key={r.id} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{r.fileName}</span>
              {r.delivered ? (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Check aria-hidden="true" className="size-4 text-success" />
                  {t("common.export-queue.saved")}
                </span>
              ) : (
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => void deliver(r.id, r.fileName)}
                  aria-label={t("common.export-queue.share-file", { name: r.fileName })}
                >
                  <Share2 aria-hidden="true" />
                  {t("common.export-queue.share")}
                </Button>
              )}
            </li>
          ))}
          {q.failed.map(f => (
            <li key={`failed-${f.fileName}`} className="flex items-start gap-2 text-sm">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{f.fileName}</span>
                <span className="block text-xs text-muted-foreground">{f.reason}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
