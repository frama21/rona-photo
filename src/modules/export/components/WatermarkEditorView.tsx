import { useEffect, useRef } from "react"
import { ChevronLeft, Image as ImageIcon, Type } from "lucide-react"
import type { WatermarkKind } from "@/shared/entities/preset"
import { Button, Input, ToggleGroup, ToggleGroupItem } from "@/shared/components/ui"
import type { ExportForm } from "@/modules/export/types/use-export-form.types"
import { WatermarkPreview } from "./WatermarkPreview"
import { SliderRow } from "./SliderRow"
import { useT } from "@/shared/i18n"

/**
 * The watermark editor, shown in place of the settings inside the same dialog: a live preview on one photo with the
 * nine position dots, then text or logo, opacity and size. Back returns to the settings (focus goes to "Back" on open).
 * @param props - `form`: the export form.
 * @returns The view.
 */
export function WatermarkEditorView({
  form
}: Readonly<{
  form: Pick<
    ExportForm,
    "settings" | "records" | "updateWatermark" | "watermarkKind" | "logoUrl" | "handleLogoUpload" | "setView"
  >
}>) {
  const t = useT()
  const { settings, records, updateWatermark, watermarkKind, logoUrl, handleLogoUpload, setView } = form
  const wm = settings.watermark
  const back = useRef<HTMLButtonElement>(null)
  const logoInput = useRef<HTMLInputElement>(null)

  useEffect(() => back.current?.focus(), [])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button variant="text" size="regular" ref={back} onClick={() => setView("main")}>
          <ChevronLeft aria-hidden="true" />
          {t("common.back")}
        </Button>
        <h3 className="text-sm font-medium">{t("export.watermark-section.watermark")}</h3>
      </div>
      <p className="text-xs text-muted-foreground">{t("export.watermark.editor-hint")}</p>

      {records[0] && (
        <WatermarkPreview
          record={records[0]}
          settings={settings}
          onPosition={p => updateWatermark("position", p)}
        />
      )}

      <div className="flex flex-col gap-3">
        <ToggleGroup
          type="single"
          value={watermarkKind}
          onValueChange={v => v && updateWatermark("kind", v as WatermarkKind)}
          aria-label={t("export.watermark-section.watermark-type")}
          variant="outline"
          size="sm"
          className="self-start"
        >
          <ToggleGroupItem value="text" className="text-xs">
            <Type aria-hidden="true" />
            {t("export.watermark-section.text")}
          </ToggleGroupItem>
          <ToggleGroupItem value="image" className="text-xs">
            <ImageIcon aria-hidden="true" />
            {t("export.watermark-section.graphic")}
          </ToggleGroupItem>
        </ToggleGroup>

        {watermarkKind === "text" ? (
          <Input
            size="regular"
            id="export-wm-text"
            name="export-wm-text"
            aria-label={t("export.watermark-section.watermark-text")}
            placeholder={t("export.watermark-section.your-name")}
            value={wm.text}
            onChange={e => updateWatermark("text", e.target.value)}
            className="text-xs"
          />
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={t("export.watermark-section.watermark-preview")}
                  className="size-10 shrink-0 rounded border border-panel-border bg-checkerboard object-contain"
                />
              ) : (
                <div className="flex size-10 shrink-0 items-center justify-center rounded border border-dashed border-panel-border text-muted-foreground">
                  <ImageIcon aria-hidden="true" className="size-4" />
                </div>
              )}
              <input
                ref={logoInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0]
                  e.target.value = ""
                  if (file) void handleLogoUpload(file)
                }}
              />
              <Button variant="outlined" size="regular" type="button" onClick={() => logoInput.current?.click()}>
                {wm.imageRef ? t("export.watermark-section.replace") : t("export.watermark-section.choose-logo")}
              </Button>
              {wm.imageRef && (
                <Button
                  variant="text"
                  size="regular"
                  type="button"
                  onClick={() => updateWatermark("imageRef", null)}
                >
                  {t("export.watermark-section.remove")}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("export.watermark-section.png-with-transparency-works")}
            </p>
          </div>
        )}

        <SliderRow
          id="export-wm-opacity"
          label={t("common.opacity")}
          ariaLabel={t("export.watermark.opacity-label")}
          value={wm.opacity}
          min={0}
          max={100}
          suffix="%"
          onChange={v => updateWatermark("opacity", v)}
        />
        <SliderRow
          id="export-wm-scale"
          label={t("common.size")}
          ariaLabel={
            watermarkKind === "image"
              ? t("export.watermark-section.size-label")
              : t("export.watermark-section.scale-label")
          }
          value={wm.scale}
          min={1}
          max={watermarkKind === "image" ? 50 : 20}
          suffix="%"
          onChange={v => updateWatermark("scale", v)}
        />
      </div>
    </div>
  )
}
