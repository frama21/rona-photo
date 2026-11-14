import { X } from "lucide-react"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useImportStore } from "../stores/import.store"

/** "N photos ready", with a button that clears them (hidden while importing). */
export function StagedFiles() {
  const t = useT()
  const count = useImportStore(s => s.files.length)
  const importing = useImportStore(s => s.importing)
  if (count === 0 || importing) return null
  return (
    <div className="flex items-center justify-between rounded-md border border-panel-border bg-panel px-3 py-2">
      <p className="text-xs text-foreground">{t("import.import-dialog.ready", { count })}</p>
      <Button
        variant="text"
        size="small"
        aria-label={t("import.import-dialog.clear-staged-files")}
        onClick={() => useImportStore.getState().clearFiles()}
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
  )
}
