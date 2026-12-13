import { Lock } from "lucide-react"
import { Label, Switch } from "@/shared/components/ui"
import { anyRecordHasLocation } from "@/features/export/helpers/export-form.helpers"
import type { ExportForm } from "@/features/export/types/use-export-form.types"
import { FormSection } from "./FormSection"
import { useT } from "@/shared/i18n"

/**
 * Metadata: the copyright is always written (shown locked); camera info and location are two independent switches,
 * location off by default for privacy with a warning when a photo in the batch has one.
 * @param props - `form`: the export form.
 * @returns The section.
 */
export function MetadataSection({
  form
}: Readonly<{
  form: Pick<ExportForm, "settings" | "update" | "records" | "cameraInfo" | "setCameraInfo">
}>) {
  const t = useT()
  const { settings, update, records, cameraInfo, setCameraInfo } = form
  const locationInBatch = anyRecordHasLocation(records)

  return (
    <FormSection title={t("common.metadata")} hint={t("export.section.metadata-hint")}>
      <div className="flex items-center justify-between gap-3" aria-describedby="export-copyright-note">
        <span className="flex items-center gap-1.5 text-xs">
          <Lock aria-hidden="true" className="size-3.5 text-muted-foreground" />
          {t("export.metadata.copyright")}
        </span>
        <span id="export-copyright-note" className="text-xs text-muted-foreground">
          {t("export.metadata.copyright-always")}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Label htmlFor="export-camera-info" className="text-xs">
            {t("export.metadata.camera")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("export.metadata.camera-hint")}</p>
        </div>
        <Switch id="export-camera-info" checked={cameraInfo} onCheckedChange={v => setCameraInfo(v === true)} />
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Label htmlFor="export-include-location" className="text-xs">
            {t("export.metadata.location")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("export.metadata.location-hint")}</p>
        </div>
        <Switch
          id="export-include-location"
          checked={settings.includeLocation}
          onCheckedChange={v => update("includeLocation", v === true)}
        />
      </div>
      {settings.includeLocation && locationInBatch && (
        <p role="note" className="text-xs text-warning">
          {t("export.image-settings-column.location-warning")}
        </p>
      )}
    </FormSection>
  )
}
