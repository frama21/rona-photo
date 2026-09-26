import { Label, Slider, ToggleGroup, ToggleGroupItem } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEnhanceTargets } from "../hooks/use-enhance-targets.hook"
import { useEnhanceStore } from "../stores/enhance.store"
import { SourcePreview } from "./SourcePreview"

/** The chosen enhancement's preview and its setting (denoise strength or upscale factor). */
export function EnhanceSettings() {
  const t = useT()
  const { rawCount, previewImage } = useEnhanceTargets()
  const selected = useEnhanceStore(s => s.selected)
  const strength = useEnhanceStore(s => s.strength)
  const scale = useEnhanceStore(s => s.scale)
  const set = useEnhanceStore(s => s.set)

  if (!selected || !previewImage)
    return <p className="text-xs text-muted-foreground">{t("ai.enhancement-dialog.select-an-enhancement-to")}</p>
  return (
    <div className="flex items-start gap-4 rounded-lg border border-panel-border bg-panel/60 p-3">
      <SourcePreview
        image={previewImage}
        caption={
          (selected === "denoise" ? `Denoise · ${strength}%` : `Super-Resolution · ${scale}×`) +
          (rawCount > 1 ? " · first of " + rawCount : "")
        }
      />
      <div className="min-w-0 flex-1 space-y-3">
        {selected === "denoise" ? (
          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="enhance-strength" className="text-xs">
                {t("ai.enhancement-dialog.strength")}
              </Label>
              <span className="text-xs tabular-nums text-muted-foreground">{strength}%</span>
            </div>
            <Slider
              id="enhance-strength"
              aria-label={t("ai.enhancement-dialog.denoise-strength")}
              className="mt-2"
              min={0}
              max={100}
              step={1}
              value={[strength]}
              onValueChange={([v]) => set({ strength: v })}
            />
          </div>
        ) : (
          <div>
            <Label className="text-xs">{t("common.scale")}</Label>
            <ToggleGroup
              type="single"
              value={String(scale)}
              onValueChange={v => v && set({ scale: v === "4" ? 4 : 2 })}
              className="mt-2 justify-start"
            >
              <ToggleGroupItem value="2" className="px-4 text-xs">
                2×
              </ToggleGroupItem>
              <ToggleGroupItem value="4" className="px-4 text-xs">
                4×
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        )}
        <p className="text-xs leading-snug text-muted-foreground">
          {t("ai.enhancement-dialog.applied-to-the-raw")}
        </p>
      </div>
    </div>
  )
}
