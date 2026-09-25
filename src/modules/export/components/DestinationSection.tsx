import { FolderOpen } from "lucide-react"
import type { ExportDestinationKind } from "../services/export.service"
import { Button, Label } from "@/shared/components/ui"
import type { ExportForm } from "../hooks/use-export-form.hook"
import { SelectField } from "./SelectRow"
import { useT } from "@/shared/i18n"

const HELP: Record<ExportDestinationKind, string> = {
  folder: "All photos are written here — you are asked once, not per photo.",
  source: "Each photo is written next to its original file.",
  downloads: "Files go to your browser's download folder."
}

/** Location (UID §14.3): one destination for the whole batch. */
export function DestinationSection({
  form
}: {
  form: Pick<
    ExportForm,
    "canPickFolder" | "projectMode" | "destinationKind" | "setDestinationKind" | "exportFolder" | "chooseFolder"
  >
}) {
  const t = useT()

  const { canPickFolder, projectMode, destinationKind, setDestinationKind, exportFolder, chooseFolder } = form
  const options: Array<{ value: ExportDestinationKind; label: string }> = [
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
      <p className="text-xs text-muted-foreground">{HELP[destinationKind]}</p>
    </div>
  )
}
