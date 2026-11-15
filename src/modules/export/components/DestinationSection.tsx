import { FolderOpen } from "lucide-react"
import type { ExportDestinationKind } from "@/modules/export/types/export.types"
import { Button, ToggleGroup, ToggleGroupItem } from "@/shared/components/ui"
import type { ExportForm } from "@/modules/export/types/use-export-form.types"
import { HELP } from "@/modules/export/constants/destination-section.constant"
import { FormSection } from "./FormSection"
import { useT } from "@/shared/i18n"

/**
 * Save to: one tap between the destinations this device offers; a folder shows its name with a single Choose/Change
 * button (asked once for the whole batch).
 * @param props - `form`: the export form.
 * @returns The section.
 */
export function DestinationSection({
  form
}: Readonly<{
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
}>) {
  const t = useT()
  const { canPickFolder, projectMode, destinationKind, setDestinationKind, exportFolder, chooseFolder, limits } =
    form
  const options: Array<{ value: ExportDestinationKind; label: string }> = [
    ...(limits.shareFirst ? [{ value: "share" as const, label: t("export.destination-section.share") }] : []),
    ...(canPickFolder ? [{ value: "folder" as const, label: t("export.destination.folder") }] : []),
    ...(projectMode === "directory"
      ? [{ value: "source" as const, label: t("export.destination-section.same-as-source") }]
      : []),
    { value: "downloads", label: t("export.destination-section.downloads") }
  ]

  return (
    <FormSection title={t("export.section.save-to")} hint={t(HELP[destinationKind])}>
      <ToggleGroup
        type="single"
        value={destinationKind}
        onValueChange={v => v && setDestinationKind(v as ExportDestinationKind)}
        aria-label={t("export.section.save-to")}
        variant="outline"
        size="sm"
        className="flex-wrap justify-start"
      >
        {options.map(o => (
          <ToggleGroupItem key={o.value} value={o.value} className="text-xs">
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {destinationKind === "folder" && (
        <div className="flex items-center gap-2 rounded-md border border-panel-border bg-panel p-2">
          <FolderOpen aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-xs" title={exportFolder?.name}>
            {exportFolder ? exportFolder.name : t("export.destination-section.no-folder")}
          </span>
          <Button
            variant="outlined"
            size="regular"
            type="button"
            className="shrink-0"
            onClick={() => void chooseFolder()}
          >
            {exportFolder ? t("export.destination-section.change") : t("export.destination-section.choose")}
          </Button>
        </div>
      )}
    </FormSection>
  )
}
