import { CheckboxField } from "@/shared/components/ui"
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
      <div className="flex flex-col gap-2.5">
        <CheckboxField
          label={t("import.import-dialog.include-subfolders")}
          description={t("import.import-dialog.include-subfolders.hint")}
          checked={includeSubfolders}
          onCheckedChange={v => setOption("includeSubfolders", v === true)}
        />
        <CheckboxField
          label={t("import.import-dialog.read-edits-from-xmp")}
          description={t("import.import-dialog.read-edits-from-xmp.hint")}
          checked={readSidecars}
          onCheckedChange={v => setOption("readSidecars", v === true)}
        />
        <CheckboxField
          label={t("import.import-dialog.don-t-import-suspected")}
          description={t("import.import-dialog.don-t-import-suspected.hint")}
          checked={skipDuplicates}
          onCheckedChange={v => setOption("skipDuplicates", v === true)}
        />
      </div>

      <p className="text-xs text-muted-foreground">{t("import.import-dialog.supported-jpeg-png-webp")}</p>
    </>
  )
}
