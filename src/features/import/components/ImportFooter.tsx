import { useAppStore } from "@/app/stores"
import { importFiles } from "@/shared/services/catalog"
import { Button, DialogFooter, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helpers"
import { setImportOpen } from "../helpers/close-import.helpers"
import { summaryDescription } from "../helpers/import.helpers"
import { useImportStore } from "../stores/import.store"

/** Cancel and Import: imports the staged files and reports the result. */
export function ImportFooter() {
  const t = useT()
  const projectId = useAppStore(s => s.catalog.projectId)
  const count = useImportStore(s => s.files.length)
  const importing = useImportStore(s => s.importing)

  /** Imports the listed files and reports the result. */
  const handleImport = async () => {
    const { files, readSidecars, skipDuplicates, setImporting, clearFiles } = useImportStore.getState()
    if (files.length === 0 || !projectId) return
    setImporting(true)
    try {
      // The checkbox is read here, not when files are staged, so it also governs the picker and folder routes
      // and can be flipped at any time before Import (SRS-FTR-004).
      const queue = readSidecars ? files : files.map(({ file, relativePath }) => ({ file, relativePath }))
      // The dialog closes as soon as the import starts, so the Library fills up behind it while the status bar shows
      // the progress (and a ✕ to cancel).
      clearFiles()
      useAppStore.getState().ui.setImportDialogOpen(false)
      const summary = await importFiles(queue, { skipDuplicates })
      toast({
        type: summary.errors.length > 0 || summary.cancelled ? "warning" : "success",
        title: summary.cancelled
          ? t("import.import-dialog.import-cancelled", { count: summary.imported })
          : t("import.import-dialog.imported-photos", { count: summary.imported }),
        description: summaryDescription(summary, t) || undefined
      })
    } catch (err) {
      toast({ type: "error", title: t("import.import-dialog.import-failed"), description: errorMessage(err) })
    } finally {
      setImporting(false)
    }
  }

  const idleLabel =
    count > 0 ? t("import.import-dialog.import-count", { count }) : t("import.import-dialog.import")
  return (
    <DialogFooter>
      <Button variant="text" size="regular" onClick={() => setImportOpen(false)}>
        {t("common.cancel")}
      </Button>
      <Button
        variant="flat"
        color="accent"
        size="regular"
        onClick={handleImport}
        disabled={count === 0 || !projectId || importing}
      >
        {importing ? t("import.import-dialog.importing") : idleLabel}
      </Button>
    </DialogFooter>
  )
}
