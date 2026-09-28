import type { ExportColorSpace, ExportFormat } from "@/shared/entities/preset"
import { Label, Slider, ToggleGroup, ToggleGroupItem } from "@/shared/components/ui"
import { COLOR_SPACE_LABELS, FORMAT_LABELS } from "@/modules/export/constants/export-form.constant"
import { BIT_DEPTHS } from "@/modules/export/constants/image-settings-column.constant"
import { optionsOf } from "@/modules/export/helpers/select-row.helper"
import type { ExportForm } from "@/modules/export/types/use-export-form.types"
import { FormSection } from "./FormSection"
import { SelectRow } from "./SelectRow"
import { useT } from "@/shared/i18n"

/**
 * File: format as one tap (JPEG / PNG / TIFF), JPEG quality, bit depth where offered, colour space.
 * @param props - `form`: the export form.
 * @returns The section.
 */
export function FileSection({
  form
}: Readonly<{
  form: Pick<ExportForm, "settings" | "update" | "limits" | "presetMapped">
}>) {
  const t = useT()
  const { settings, update, limits, presetMapped } = form
  const formats = optionsOf(FORMAT_LABELS).filter(o => limits.allowPng || o.value !== "png")

  return (
    <FormSection title={t("export.section.file")} hint={t("export.section.file-hint")}>
      <div className="flex items-center justify-between gap-3">
        <Label id="export-format-label" className="text-xs">
          {t("export.image-settings-column.format")}
        </Label>
        <ToggleGroup
          type="single"
          value={settings.format}
          onValueChange={v => v && update("format", v as ExportFormat)}
          aria-labelledby="export-format-label"
          variant="outline"
          size="sm"
        >
          {formats.map(f => (
            <ToggleGroupItem key={f.value} value={f.value} className="min-w-14 text-xs">
              {f.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {presetMapped && (
        <p role="note" className="text-xs text-muted-foreground">
          {t("export.image-settings-column.preset-mapped")}
        </p>
      )}

      {settings.format === "jpeg" && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <Label htmlFor="export-quality" className="w-20 shrink-0 text-xs">
              {t("export.image-settings-column.quality")}
            </Label>
            <Slider
              id="export-quality"
              aria-label={t("export.image-settings-column.jpeg-quality")}
              min={1}
              max={100}
              step={1}
              value={[settings.quality]}
              onValueChange={([v]) => update("quality", v)}
            />
            <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
              {settings.quality}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{t("export.file.quality-hint")}</p>
        </div>
      )}

      {settings.format !== "jpeg" &&
        (limits.maxBitDepth === 16 ? (
          <SelectRow
            id="export-bitdepth"
            label={t("export.image-settings-column.bit-depth")}
            value={String(settings.bitDepth ?? 8)}
            options={BIT_DEPTHS}
            onChange={v => update("bitDepth", Number(v) as 8 | 16)}
            itemClass=""
          />
        ) : (
          <p className="text-xs text-muted-foreground">{t("export.image-settings-column.eight-bit-only")}</p>
        ))}
      {settings.format !== "jpeg" && limits.maxBitDepth === 16 && (settings.bitDepth ?? 8) === 16 && (
        <p className="text-xs text-muted-foreground">{t("export.image-settings-column.full-16-bit-from")}</p>
      )}

      <SelectRow<ExportColorSpace>
        id="export-colorspace"
        label={t("common.color-space")}
        value={settings.colorSpace}
        options={optionsOf(COLOR_SPACE_LABELS)}
        onChange={v => update("colorSpace", v)}
      />
      {settings.colorSpace !== "srgb" && settings.format === "tiff" && (
        <p className="text-xs text-muted-foreground">
          {t("export.image-settings-column.tiff-srgb", { space: COLOR_SPACE_LABELS[settings.colorSpace] })}
        </p>
      )}
    </FormSection>
  )
}
