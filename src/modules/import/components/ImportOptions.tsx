import { Checkbox, Label } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useImportStore } from "../stores/import.store"

/** The three import options and the supported-formats note. */
export function ImportOptions() {
  const t = useT()
  const includeSubfolders = useImportStore(s => s.includeSubfolders)
  const readSidecars = useImportStore(s => s.readSidecars)
  const skipDuplicates = useImportStore(s => s.skipDuplicates)
  const setOption = useImportStore(s => s.setOption)
  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Checkbox
            id="import-subfolders"
            checked={includeSubfolders}
            onCheckedChange={v => setOption("includeSubfolders", v === true)}
          />
          <Label htmlFor="import-subfolders" className="cursor-pointer text-xs">
            {t("import.import-dialog.include-subfolders")}
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="import-read-sidecars"
            checked={readSidecars}
            onCheckedChange={v => setOption("readSidecars", v === true)}
          />
          <Label htmlFor="import-read-sidecars" className="cursor-pointer text-xs">
            {t("import.import-dialog.read-edits-from-xmp")}
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="import-skip-duplicates"
            checked={skipDuplicates}
            onCheckedChange={v => setOption("skipDuplicates", v === true)}
          />
          <Label htmlFor="import-skip-duplicates" className="cursor-pointer text-xs">
            {t("import.import-dialog.don-t-import-suspected")}
          </Label>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{t("import.import-dialog.supported-jpeg-png-webp")}</p>
    </>
  )
}
