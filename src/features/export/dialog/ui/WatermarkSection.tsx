import { useRef } from "react"
import { Image as ImageIcon, Type } from "lucide-react"
import type { WatermarkKind, WatermarkSettings } from "@engine/domain/preset"
import { Button, Input, Label, Slider, Switch, ToggleGroup, ToggleGroupItem } from "@shared/ui"
import { WATERMARK_POSITIONS } from "../lib/export-form"
import type { ExportForm } from "../lib/use-export-form"
import { SelectRow } from "./SelectRow"

/** A labelled slider with its numeric readout, shared by opacity and scale. */
function SliderRow({
  id,
  label,
  ariaLabel,
  value,
  min,
  max,
  suffix = "",
  onChange
}: {
  id: string
  label: string
  ariaLabel: string
  value: number
  min: number
  max: number
  suffix?: string
  onChange: (v: number) => void
}) {
  return (
    <div className="flex items-center gap-3">
      <Label className="w-16 shrink-0 text-xs" htmlFor={id}>
        {label}
      </Label>
      <Slider
        id={id}
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
      />
      <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
        {value}
        {suffix}
      </span>
    </div>
  )
}

export function WatermarkSection({
  form
}: {
  form: Pick<ExportForm, "settings" | "updateWatermark" | "watermarkKind" | "logoUrl" | "handleLogoUpload">
}) {
  const { settings, updateWatermark, watermarkKind, logoUrl, handleLogoUpload } = form
  const logoInputRef = useRef<HTMLInputElement>(null)
  const wm = settings.watermark

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="export-watermark" className="text-xs">
          Watermark
        </Label>
        <Switch
          id="export-watermark"
          checked={wm.enabled}
          onCheckedChange={v => updateWatermark("enabled", v === true)}
        />
      </div>

      {wm.enabled && (
        <div className="flex flex-col gap-3 rounded-md border border-panel-border bg-panel p-3">
          <ToggleGroup
            type="single"
            value={watermarkKind}
            onValueChange={v => v && updateWatermark("kind", v as WatermarkKind)}
            className="self-start"
            aria-label="Watermark type"
          >
            <ToggleGroupItem value="text" className="h-7 px-3 text-xs">
              <Type aria-hidden className="mr-1.5 h-3 w-3" />
              Text
            </ToggleGroupItem>
            <ToggleGroupItem value="image" className="h-7 px-3 text-xs">
              <ImageIcon aria-hidden className="mr-1.5 h-3 w-3" />
              Graphic
            </ToggleGroupItem>
          </ToggleGroup>

          {watermarkKind === "text" ? (
            <Input
              id="export-wm-text"
              name="export-wm-text"
              aria-label="Watermark text"
              placeholder="© Your Name"
              value={wm.text}
              onChange={e => updateWatermark("text", e.target.value)}
              className="h-8 text-xs"
            />
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="Watermark preview"
                    className="h-10 w-10 shrink-0 rounded border border-panel-border bg-checkerboard object-contain"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-dashed border-panel-border text-muted-foreground">
                    <ImageIcon aria-hidden className="h-4 w-4" />
                  </div>
                )}
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0]
                    e.target.value = ""
                    if (file) void handleLogoUpload(file)
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => logoInputRef.current?.click()}
                >
                  {wm.imageRef ? "Replace…" : "Choose Logo…"}
                </Button>
                {wm.imageRef && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => updateWatermark("imageRef", null)}
                  >
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">PNG with transparency works best · max 5MB</p>
            </div>
          )}

          <SelectRow
            id="export-wm-position"
            label="Position"
            value={wm.position}
            options={WATERMARK_POSITIONS}
            onChange={(v: WatermarkSettings["position"]) => updateWatermark("position", v)}
            triggerClass="w-36"
          />
          <SliderRow
            id="export-wm-opacity"
            label="Opacity"
            ariaLabel="Watermark opacity"
            value={wm.opacity}
            min={0}
            max={100}
            onChange={v => updateWatermark("opacity", v)}
          />
          <SliderRow
            id="export-wm-scale"
            label={watermarkKind === "image" ? "Size" : "Scale"}
            ariaLabel={watermarkKind === "image" ? "Watermark size" : "Watermark scale"}
            value={wm.scale}
            min={1}
            max={watermarkKind === "image" ? 50 : 20}
            suffix="%"
            onChange={v => updateWatermark("scale", v)}
          />
        </div>
      )}
    </>
  )
}
