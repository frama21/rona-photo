import { FolderOpen } from "lucide-react"
import type { ExportDestinationKind } from "@/modules/export/types/export.types"
import { Button, Label } from "@/shared/components/ui"
import type { ExportForm } from "@/modules/export/types/use-export-form.types"
import { SelectField } from "./SelectRow"
import { useT } from "@/shared/i18n"
import { HELP } from "@/modules/export/constants/destination-section.constant"

/** Location (UID §14.3): one destination for the whole batch. */
export function DestinationSection({
  form
}: {
  form: Pick<
    ExportForm,
    | "canPickFolder"
    | "projectMode"
    | "destinationKind"
    | "setDestinationKind"
    | "exportFolder"
    | "chooseFolder"
    | "limits"
  >
}) {
  const t = useT()

  const { canPickFolder, projectMode, destinationKind, setDestinationKind, exportFolder, chooseFolder, limits } =
    form
  const options: Array<{ value: ExportDestinationKind; label: string }> = [
    ...(limits.shareFirst ? [{ value: "share" as const, label: t("export.destination-section.share") }] : []),
    ...(canPickFolder ? [{ value: "folder" as const, label: t("export.destination-section.choose-folder") }] : []),
    ...(projectMode === "directory"
      ? [{ value: "source" as const, label: t("export.destination-section.same-as-source") }]
      : []),
    { value: "downloads", label: t("export.destination-section.downloads") }
  ]
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="export-destination" className="text-xs">
        {t("export.destination-section.destination")}
      </Label>
      <SelectField
        id="export-destination"
        value={destinationKind}
        options={options}
        onChange={setDestinationKind}
        triggerClass="w-full"
      />

      {destinationKind === "folder" && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 shrink-0 gap-1.5 text-xs"
            onClick={() => void chooseFolder()}
          >
            <FolderOpen aria-hidden className="h-3.5 w-3.5" />
            {exportFolder ? t("export.destination-section.change") : t("export.destination-section.choose")}
          </Button>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={exportFolder?.name}>
            {exportFolder ? exportFolder.name : t("export.destination-section.no-folder")}
          </span>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t(HELP[destinationKind])}</p>
    </div>
  )
}
