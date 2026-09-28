import { Button } from "@/shared/components/ui"
import { describeExport } from "@/modules/export/helpers/export-summary.helper"
import type { ExportForm } from "@/modules/export/types/use-export-form.types"
import { useT } from "@/shared/i18n"

/**
 * The dialog's footer, kept in view while the settings scroll: what will be produced, where progress shows, and the
 * actions (full-width Export on phones).
 * @param props - `form`, `onCancel`, `onExport`.
 * @returns The footer.
 */
export function ExportFooter({
  form,
  onCancel,
  onExport
}: {
  form: Pick<ExportForm, "settings" | "records" | "limits">
  onCancel: () => void
  onExport: () => void
}) {
  const t = useT()
  const { settings, records, limits } = form
  return (
    <div className="sticky -bottom-6 z-10 -mx-6 -mb-6 flex flex-col gap-3 border-t border-panel-border bg-background px-6 py-4 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <p aria-live="polite" className="text-xs font-medium text-foreground">
          {describeExport(settings, records.length, t)}
        </p>
        <p className="text-xs text-muted-foreground">
          {limits.shareFirst
            ? t("export.dialog.progress-sheet")
            : t("export.export-dialog.progress-and-cancel-appear")}
        </p>
      </div>
      <div className="flex flex-col-reverse gap-2 md:flex-row">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button size="sm" onClick={onExport} disabled={records.length === 0} className="md:min-w-24">
          {t("common.export")}
        </Button>
      </div>
    </div>
  )
}
