import { useState } from "react"
import { Droplets, Loader2 } from "lucide-react"
import { useAppStore } from "@shared/store"
import { COLOR_PARAMS } from "@engine/domain/edit-settings"
import { estimateAutoWB } from "@features/ai"
import { Button, Label, Switch, toast } from "@shared/ui"
import { sampleActiveImageData } from "../../lib/sample-image-data"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions } from "./PanelChrome"
import { useT } from "@shared/i18n"

/* Slider track gradients (inline hsl allowed for these functional color ramps). */
const TEMP_GRADIENT = "linear-gradient(to right, hsl(220 75% 60%), hsl(45 90% 60%))"
const TINT_GRADIENT = "linear-gradient(to right, hsl(120 60% 45%), hsl(300 65% 55%))"

export function ColorPanel(props: { compact?: boolean }): React.JSX.Element {
  const t = useT()

  const { compact } = props
  const [busy, setBusy] = useState(false)
  const monochrome = useAppStore(s => s.editor.editSettings.monochrome)

  const toggleMonochrome = (checked: boolean): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment("monochrome", checked)
    editor.commitHistory(checked ? "B&W On" : "B&W Off")
  }

  const handleAutoWB = async (): Promise<void> => {
    setBusy(true)
    try {
      const imageData = await sampleActiveImageData()
      if (!imageData) {
        toast({
          type: "warning",
          title: t("develop.color-panel.auto-wb-unavailable"),
          description: t("common.could-not-load")
        })
        return
      }
      const { temp, tint } = estimateAutoWB(imageData)
      const { editor } = useAppStore.getState()
      editor.setAdjustment("temp", temp)
      editor.setAdjustment("tint", tint)
      editor.commitHistory("Auto White Balance")
    } catch {
      toast({ type: "error", title: t("develop.color-panel.auto-white-balance-failed") })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PanelActions panel="color">
        <div className="flex items-center gap-1.5">
          <Switch id="color-bw-switch" checked={monochrome} onCheckedChange={toggleMonochrome} />
          <Label htmlFor="color-bw-switch" className="text-xs">
            {t("develop.color-panel.b-w")}
          </Label>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-xs"
          disabled={busy}
          onClick={() => void handleAutoWB()}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {t("develop.color-panel.auto-wb")}
        </Button>
      </PanelActions>
      <AdjustmentSlider
        label={t("common.temp")}
        path="temp"
        meta={COLOR_PARAMS.temp}
        compact={compact}
        trackGradient={TEMP_GRADIENT}
      />
      <AdjustmentSlider
        label={t("common.tint")}
        path="tint"
        meta={COLOR_PARAMS.tint}
        compact={compact}
        trackGradient={TINT_GRADIENT}
      />
      <AdjustmentSlider
        label={t("common.vibrance")}
        path="vibrance"
        meta={COLOR_PARAMS.vibrance}
        compact={compact}
      />
      <AdjustmentSlider
        label={t("common.saturation")}
        path="saturation"
        meta={COLOR_PARAMS.saturation}
        compact={compact}
      />
    </div>
  )
}
