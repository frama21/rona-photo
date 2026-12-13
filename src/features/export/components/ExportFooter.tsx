import { Button } from "@/shared/components/ui"
import { describeExport } from "@/features/export/helpers/export-summary.helpers"
import type { ExportForm } from "@/features/export/types/use-export-form.types"
import { useT } from "@/shared/i18n"

/**
 * The dialog's footer, kept in view while the settings scroll: what will be produced, where progress shows, and the
 * actions (full-width Export on phones).
 * @param props - `form`, `onCancel`, `onExport`.
 * @returns The footer.
 */
export function ExportFooter({
  form,
  starting = false,
  onCancel,
  onExport
}: Readonly<{
  form: Pick<ExportForm, "settings" | "records" | "limits">
  /** The destination is being asked for: Export is busy and ignores clicks. */
  starting?: boolean
  onCancel: () => void
  onExport: () => void
}>) {
  const t = useT()
  const { settings, records, limits } = form
  return (
    <div className="-mx-6 -mb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] flex flex-col gap-3 border-t border-border bg-surface-raised px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:flex-row md:items-center md:justify-between md:pb-4">
      <div className="min-w-0">
        <p aria-live="polite" className="text-xs font-medium text-pretty text-foreground">
          {describeExport(settings, records.length, t)}
        </p>
        <p className="text-xs text-muted-foreground">
          {limits.shareFirst
            ? t("export.dialog.progress-sheet")
            : t("export.export-dialog.progress-and-cancel-appear")}
        </p>
      </div>
      <div className="flex gap-2 max-md:[&>*]:flex-1 md:flex-row">
        <Button variant="text" size="regular" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button
          variant="flat"
          color="accent"
          size="regular"
          onClick={onExport}
          disabled={records.length === 0}
          loading={starting}
          className="md:min-w-24"
        >
          {t("common.export")}
        </Button>
      </div>
    </div>
  )
}
