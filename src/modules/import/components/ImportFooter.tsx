import { useAppStore } from "@/app/stores"
import { importFiles } from "@/shared/services/catalog"
import { Button, DialogFooter, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"
import { setImportOpen } from "../helpers/close-import.helper"
import { summaryDescription } from "../helpers/import.helper"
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
      const summary = await importFiles(queue, { skipDuplicates })
      toast({
        type: summary.errors.length > 0 ? "warning" : "success",
        title: t("import.import-dialog.imported-photos", { count: summary.imported }),
        description: summaryDescription(summary, t) || undefined
      })
      clearFiles()
      useAppStore.getState().ui.setImportDialogOpen(false)
    } catch (err) {
      toast({ type: "error", title: t("import.import-dialog.import-failed"), description: errorMessage(err) })
    } finally {
      setImporting(false)
    }
  }

  return (
    <DialogFooter>
      <Button variant="ghost" size="sm" onClick={() => setImportOpen(false)}>
        {t("common.cancel")}
      </Button>
      <Button size="sm" onClick={handleImport} disabled={count === 0 || !projectId || importing}>
        {importing
          ? t("import.import-dialog.importing")
          : count > 0
            ? t("import.import-dialog.import-count", { count })
            : t("import.import-dialog.import")}
      </Button>
    </DialogFooter>
  )
}
