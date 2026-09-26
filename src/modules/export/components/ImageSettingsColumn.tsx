import type {
  ExportColorSpace,
  ExportFormat,
  MetadataMode,
  ResizeMode,
  SharpenTarget
} from "@/shared/entities/preset"
import { Input, Label, Separator, Slider, Switch } from "@/shared/components/ui"
import { anyRecordHasLocation } from "../helpers/export-form.helper"
import {
  COLOR_SPACE_LABELS,
  FORMAT_LABELS,
  METADATA_LABELS,
  RESIZE_LABELS,
  SHARPEN_LABELS
} from "@/modules/export/constants/export-form.constant"
import type { ExportForm } from "@/modules/export/types/use-export-form.types"
import { SelectField, SelectRow } from "./SelectRow"
import { optionsOf, translatedOptions } from "@/modules/export/helpers/select-row.helper"
import { WatermarkSection } from "./WatermarkSection"
import { useT } from "@/shared/i18n"
import { BIT_DEPTHS } from "@/modules/export/constants/image-settings-column.constant"

/** Left column of the export dialog: format, quality, size, colour, sharpening, metadata and watermark. */
export function ImageSettingsColumn({ form }: { form: ExportForm }) {
  const t = useT()

  const { settings, update, records, limits, presetMapped } = form
  const formats = optionsOf(FORMAT_LABELS).filter(o => limits.allowPng || o.value !== "png")
  const resizeIsMp = settings.resizeMode === "megapixels"
  const resizeDisplayValue = resizeIsMp ? settings.resizeValue / 100 : settings.resizeValue
  const locationInBatch = anyRecordHasLocation(records)

  return (
    <div className="flex flex-col gap-3">
      <SelectRow<ExportFormat>
        id="export-format"
        label={t("export.image-settings-column.format")}
        value={settings.format}
        options={formats}
        onChange={v => update("format", v)}
      />
      {presetMapped && (
        <p role="note" className="text-xs text-muted-foreground">
          {t("export.image-settings-column.preset-mapped")}
        </p>
      )}

      {settings.format === "jpeg" && (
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
      )}

      {settings.format !== "jpeg" && limits.maxBitDepth === 8 && (
        <p className="text-xs text-muted-foreground">{t("export.image-settings-column.eight-bit-only")}</p>
      )}
      {settings.format !== "jpeg" && limits.maxBitDepth === 16 && (
        <SelectRow
          id="export-bitdepth"
          label={t("export.image-settings-column.bit-depth")}
          value={String(settings.bitDepth ?? 8)}
          options={BIT_DEPTHS}
          onChange={v => update("bitDepth", Number(v) as 8 | 16)}
          itemClass=""
        />
      )}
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
        <p className="text-right text-xs text-muted-foreground">
          {t("export.image-settings-column.tiff-srgb", { space: COLOR_SPACE_LABELS[settings.colorSpace] })}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="export-resize" className="text-xs">
          {t("export.image-settings-column.resize")}
        </Label>
        <div className="flex items-center gap-2">
          <SelectField<ResizeMode>
            id="export-resize"
            value={settings.resizeMode}
            options={translatedOptions(RESIZE_LABELS, t)}
            onChange={v => update("resizeMode", v)}
            triggerClass="w-32"
          />
          {settings.resizeMode !== "original" && (
            <div className="flex items-center gap-1">
              <Input
                id="export-resize-value"
                name="export-resize-value"
                type="number"
                aria-label={
                  resizeIsMp
                    ? t("export.image-settings-column.target-mp")
                    : t("export.image-settings-column.target-px")
                }
                min={resizeIsMp ? 0.1 : 16}
                step={resizeIsMp ? 0.1 : 1}
                value={resizeDisplayValue}
                onChange={e => {
                  const n = Number(e.target.value)
                  if (!Number.isFinite(n)) return
                  update("resizeValue", resizeIsMp ? Math.round(n * 100) : Math.round(n))
                }}
                className="h-8 w-20 text-xs"
              />
              <span className="text-xs text-muted-foreground">
                {resizeIsMp
                  ? t("export.image-settings-column.unit-mp")
                  : t("export.image-settings-column.unit-px")}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="export-ppi" className="text-xs">
          {t("export.image-settings-column.resolution")}
        </Label>
        <div className="flex items-center gap-1">
          <Input
            id="export-ppi"
            type="number"
            min={72}
            max={600}
            value={settings.ppi}
            onChange={e => {
              const n = Number(e.target.value)
              if (!Number.isFinite(n)) return
              update("ppi", Math.min(600, Math.max(72, Math.round(n))))
            }}
            className="h-8 w-20 text-xs"
          />
          <span className="text-xs text-muted-foreground">{t("export.image-settings-column.ppi")}</span>
        </div>
      </div>

      <SelectRow<SharpenTarget>
        id="export-sharpen"
        label={t("export.image-settings-column.sharpen-for")}
        value={settings.sharpenFor}
        options={translatedOptions(SHARPEN_LABELS, t)}
        onChange={v => update("sharpenFor", v)}
      />

      <SelectRow<MetadataMode>
        id="export-metadata"
        label={t("common.metadata")}
        value={settings.metadata}
        options={translatedOptions(METADATA_LABELS, t)}
        onChange={v => update("metadata", v)}
      />
      <p className="text-right text-xs text-muted-foreground">
        {t("export.image-settings-column.all-keeps-exif-for")}
      </p>

      {settings.metadata === "all" && (
        <>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="export-include-location" className="text-xs">
              {t("export.image-settings-column.include-location")}
            </Label>
            <Switch
              id="export-include-location"
              checked={settings.includeLocation}
              onCheckedChange={v => update("includeLocation", v === true)}
            />
          </div>
          {settings.includeLocation && locationInBatch && (
            <p className="text-right text-xs text-warning">{t("export.image-settings-column.location-warning")}</p>
          )}
        </>
      )}

      <Separator />

      <WatermarkSection form={form} />
    </div>
  )
}
