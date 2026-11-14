import { useState } from "react"
import { Droplets, Loader2 } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helper"
import { COLOR_PARAMS } from "@/shared/entities/edit-settings"
import { estimateAutoWB } from "@/core/ai/helpers/auto-enhance.helper"
import { Button, CHIP_CLASS, Label, Switch, toast } from "@/shared/components/ui"
import { sampleActiveImageData } from "../../helpers/sample-image-data.helper"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions, ResetPanelButton } from "./PanelChrome"
import { ColorGradingPanel } from "./ColorGradingPanel"
import { HSLPanel } from "./HSLPanel"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"
import { useDevelopUiStore } from "../../../../stores/develop-ui.store"
import { useEditingImage } from "@/modules/develop/hooks/use-editing-image.hook"
import { isPv2Raw } from "@/shared/entities/image-record"
import { asShotWbDisplays } from "../../helpers/color-panel.helper"
import { PILL_TIGHT, TEMP_GRADIENT, TINT_GRADIENT } from "../../constants/color-panel.constant"
import { errorMessage } from "@/core/helpers/error-message.helper"

/**
 * `compact` (mobile) follows Lightroom: Color holds Grading and Color Mix (HSL) as sub-views opened from chips
 * above the B&W / Auto WB row; each sub-view has a Done that returns here. Desktop keeps the accordion.
 */
export function ColorPanel(props: { compact?: boolean } = {}): React.JSX.Element {
  const t = useT()

  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<"base" | "grading" | "mix">("base")
  const monochrome = useEditorStore(s => s.editSettings.monochrome)
  const rawPreview = useDevelopUiStore(s => s.rawPreview)
  const image = useEditingImage()
  const asShot = image && isPv2Raw(image) ? image.asShot : undefined
  const wb = asShot ? asShotWbDisplays(asShot) : null

  /**
   * Turns black & white on or off (one undo step).
   * @param checked - Whether B&W is on.
   */
  const toggleMonochrome = (checked: boolean): void => {
    const editor = useEditorStore.getState()
    editor.setAdjustment("monochrome", checked)
    editor.commitHistory(checked ? "B&W On" : "B&W Off")
  }

  /** Estimates and applies white balance from the photo (one undo step). */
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
      const editor = useEditorStore.getState()
      editor.setAdjustment("temp", temp)
      editor.setAdjustment("tint", tint)
      editor.commitHistory("Auto White Balance")
    } catch (err) {
      toast({
        type: "error",
        title: t("develop.color-panel.auto-white-balance-failed"),
        description: errorMessage(err)
      })
    } finally {
      setBusy(false)
    }
  }

  if (props.compact && view !== "base") {
    /**
     * Returns from a sub-view to the base Color view.
     * @returns Nothing.
     */
    const back = (): void => setView("base")
    return (
      <div key={view} className="animate-sub-in">
        {view === "grading" ? <ColorGradingPanel onDone={back} /> : <HSLPanel onDone={back} />}
      </div>
    )
  }

  return (
    <div key="base" className={props.compact ? "animate-sub-in" : undefined}>
      {props.compact ? (
        // Mobile: one row - the two sub-views, a divider, the B&W and Auto WB actions as matching pills (B&W fills
        // when on), and the reset at the end like every other panel's chip row. Slightly tighter pills so all four
        // fit a 390 px phone without scrolling.
        <div className="mb-1 flex items-center gap-1">
          <div className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 py-0.5">
            {/* sub-views */}
            {(
              [
                ["grading", t("develop.panel-registry.grading")],
                ["mix", t("develop.panel-registry.color-mix")]
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" className={cn(CHIP_CLASS, PILL_TIGHT)} onClick={() => setView(id)}>
                {label}
              </button>
            ))}
            <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-panel-border" />
            <button
              type="button"
              aria-pressed={monochrome}
              data-active={monochrome ? "" : undefined}
              className={cn(CHIP_CLASS, PILL_TIGHT)}
              onClick={() => toggleMonochrome(!monochrome)}
            >
              {t("develop.color-panel.b-w")}
            </button>
            <button
              type="button"
              disabled={busy}
              aria-busy={busy || undefined}
              className={cn(CHIP_CLASS, PILL_TIGHT, "inline-flex items-center gap-1 disabled:opacity-60")}
              onClick={() => void handleAutoWB()}
            >
              {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
              {t("develop.color-panel.auto-wb")}
            </button>
          </div>
          <ResetPanelButton panel="color" className="shrink-0 pointer-coarse:size-8" />
        </div>
      ) : (
        <PanelActions panel="color">
          <div className="flex items-center gap-1.5">
            <Switch id="color-bw-switch" checked={monochrome} onCheckedChange={toggleMonochrome} />
            <Label htmlFor="color-bw-switch" className="text-xs">
              {t("develop.color-panel.b-w")}
            </Label>
          </div>
          <Button
            variant="text"
            size="small"
            className="h-6 px-1.5 text-xs"
            loading={busy}
            onClick={() => void handleAutoWB()}
          >
            <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
            {t("develop.color-panel.auto-wb")}
          </Button>
        </PanelActions>
      )}
      {rawPreview ? (
        <p className="text-xs text-muted-foreground">{t("develop.color-panel.wb-preview")}</p>
      ) : asShot ? (
        <p className="text-xs text-muted-foreground">
          {t("develop.color-panel.as-shot", { kelvin: asShot.kelvin, tint: asShot.tint })}
        </p>
      ) : null}
      <AdjustmentSlider
        label={t("common.temp")}
        path="temp"
        meta={COLOR_PARAMS.temp}
        trackGradient={TEMP_GRADIENT}
        display={wb?.temp}
      />
      <AdjustmentSlider
        label={t("common.tint")}
        path="tint"
        meta={COLOR_PARAMS.tint}
        trackGradient={TINT_GRADIENT}
        display={wb?.tint}
      />
      <AdjustmentSlider label={t("common.vibrance")} path="vibrance" meta={COLOR_PARAMS.vibrance} />
      <AdjustmentSlider label={t("common.saturation")} path="saturation" meta={COLOR_PARAMS.saturation} />
    </div>
  )
}
