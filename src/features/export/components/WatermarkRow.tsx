import type { ReactNode } from "react"
import { ChevronRight, Image as ImageIcon } from "lucide-react"
import { Button, Label, Switch } from "@/shared/components/ui"
import { WATERMARK_POSITIONS } from "@/features/export/constants/export-form.constants"
import type { ExportForm } from "@/features/export/types/use-export-form.types"
import { FormSection } from "./FormSection"
import { useT } from "@/shared/i18n"

/**
 * Watermark: an on/off switch; when on, what will be stamped and where, with "Edit" opening the editor view.
 * @param props - `form`: the export form.
 * @returns The section.
 */
export function WatermarkRow({
  form
}: Readonly<{
  form: Pick<ExportForm, "settings" | "updateWatermark" | "watermarkKind" | "logoUrl" | "setView">
}>) {
  const t = useT()
  const { settings, updateWatermark, watermarkKind, logoUrl, setView } = form
  const wm = settings.watermark
  const position = WATERMARK_POSITIONS.find(p => p.value === wm.position)
  const imageLabel = wm.imageRef ? t("export.watermark-section.graphic") : t("export.watermark.no-logo")
  const what = watermarkKind === "image" ? imageLabel : wm.text.trim() || t("export.watermark.no-text")
  let thumb: ReactNode = null
  if (watermarkKind === "image") {
    thumb = logoUrl ? (
      <img
        src={logoUrl}
        alt=""
        className="size-8 shrink-0 rounded border border-panel-border bg-checkerboard object-contain"
      />
    ) : (
      <ImageIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
    )
  }

  return (
    <FormSection
      title={t("export.watermark-section.watermark")}
      hint={t("export.watermark.hint")}
      action={
        <Switch
          id="export-watermark"
          aria-label={t("export.watermark-section.watermark")}
          checked={wm.enabled}
          onCheckedChange={v => updateWatermark("enabled", v === true)}
        />
      }
    >
      {wm.enabled && (
        <div className="flex items-center gap-3 rounded-md border border-panel-border bg-panel p-2.5">
          {thumb}
          <div className="min-w-0 flex-1">
            <Label className="block truncate text-xs">{what}</Label>
            <p className="text-xs text-muted-foreground">{position ? t(position.labelKey) : ""}</p>
          </div>
          <Button
            variant="outlined"
            size="small"
            onClick={() => setView("watermark")}
            aria-label={t("export.watermark.edit-label")}
            data-watermark-edit
          >
            {t("export.watermark.edit")}
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      )}
    </FormSection>
  )
}
