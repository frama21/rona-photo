import type {
  ExportColorSpace,
  ExportFormat,
  MetadataMode,
  ResizeMode,
  SharpenTarget
} from "@engine/domain/preset"
import { Input, Label, Separator, Slider } from "@shared/ui"
import {
  COLOR_SPACE_LABELS,
  FORMAT_LABELS,
  METADATA_LABELS,
  RESIZE_LABELS,
  SHARPEN_LABELS
} from "../lib/export-form"
import type { ExportForm } from "../lib/use-export-form"
import { optionsOf, SelectField, SelectRow } from "./SelectRow"
import { WatermarkSection } from "./WatermarkSection"

const BIT_DEPTHS = [
  { value: "8", label: "8-bit" },
  { value: "16", label: "16-bit" }
]

/** Left column of the export dialog: format, quality, size, colour, sharpening, metadata and watermark. */
export function ImageSettingsColumn({ form }: { form: ExportForm }) {
  const { settings, update } = form
  const resizeIsMp = settings.resizeMode === "megapixels"
  const resizeDisplayValue = resizeIsMp ? settings.resizeValue / 100 : settings.resizeValue

  return (
    <div className="flex flex-col gap-3">
      <SelectRow<ExportFormat>
        id="export-format"
        label="Format"
        value={settings.format}
        options={optionsOf(FORMAT_LABELS)}
        onChange={v => update("format", v)}
      />

      {settings.format === "jpeg" && (
        <div className="flex items-center gap-3">
          <Label htmlFor="export-quality" className="w-20 shrink-0 text-xs">
            Quality
          </Label>
          <Slider
            id="export-quality"
            aria-label="JPEG quality"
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

      {settings.format !== "jpeg" && (
        <SelectRow
          id="export-bitdepth"
          label="Bit Depth"
          value={String(settings.bitDepth ?? 8)}
          options={BIT_DEPTHS}
          onChange={v => update("bitDepth", Number(v) as 8 | 16)}
          itemClass=""
        />
      )}
      {settings.format !== "jpeg" && (settings.bitDepth ?? 8) === 16 && (
        <p className="text-xs text-muted-foreground">
          Full 16-bit from the render pipeline; falls back to 8-bit if the browser can&rsquo;t read it back.
        </p>
      )}

      <SelectRow<ExportColorSpace>
        id="export-colorspace"
        label="Color Space"
        value={settings.colorSpace}
        options={optionsOf(COLOR_SPACE_LABELS)}
        onChange={v => update("colorSpace", v)}
      />
      {settings.colorSpace !== "srgb" && settings.format === "tiff" && (
        <p className="text-right text-xs text-muted-foreground">
          TIFF exports stay sRGB — choose JPEG or PNG for {COLOR_SPACE_LABELS[settings.colorSpace]}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="export-resize" className="text-xs">
          Resize
        </Label>
        <div className="flex items-center gap-2">
          <SelectField<ResizeMode>
            id="export-resize"
            value={settings.resizeMode}
            options={optionsOf(RESIZE_LABELS)}
            onChange={v => update("resizeMode", v)}
            triggerClass="w-32"
          />
          {settings.resizeMode !== "original" && (
            <div className="flex items-center gap-1">
              <Input
                id="export-resize-value"
                name="export-resize-value"
                type="number"
                aria-label={resizeIsMp ? "Target megapixels" : "Target size in pixels"}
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
              <span className="text-xs text-muted-foreground">{resizeIsMp ? "MP" : "px"}</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="export-ppi" className="text-xs">
          Resolution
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
          <span className="text-xs text-muted-foreground">PPI</span>
        </div>
      </div>

      <SelectRow<SharpenTarget>
        id="export-sharpen"
        label="Sharpen For"
        value={settings.sharpenFor}
        options={optionsOf(SHARPEN_LABELS)}
        onChange={v => update("sharpenFor", v)}
      />

      <SelectRow<MetadataMode>
        id="export-metadata"
        label="Metadata"
        value={settings.metadata}
        options={optionsOf(METADATA_LABELS)}
        onChange={v => update("metadata", v)}
      />
      <p className="text-right text-xs text-muted-foreground">
        &ldquo;All&rdquo; keeps EXIF for JPEG originals; RAW/PNG exports carry none
      </p>

      <Separator />

      <WatermarkSection form={form} />
    </div>
  )
}
