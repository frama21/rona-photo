import { useT } from "@/shared/i18n"
import { labelOf } from "../../../../helpers/labels.helpers"
import { useId, useState } from "react"
import { Spline, Zap } from "lucide-react"
import { isToneCurveIdentity, LIGHT_PARAMS } from "@/shared/entities/edit-settings"
import { cn } from "@/shared/helpers/cn.helpers"
import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import { useDevelopUiStore } from "../../../../stores/develop-ui.store"
import { useEditorStore } from "../../../../stores/editor.store"
import { ToneCurveEditor } from "../curve/ToneCurveEditor"
import { computeAutoEnhance } from "@/core/ai/helpers/auto-enhance.helpers"
import {
  animateAutoEnhance,
  blendAutoEnhance,
  computeAutoEnhanceCNN
} from "@/features/develop/components/ai-enhance"
import { Button, toast } from "@/shared/components/ui"
import { sampleActiveImageData } from "../../helpers/sample-image-data.helpers"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions } from "./PanelChrome"
import { CNN_TIMEOUT_MS } from "../../constants/light-panel.constants"
import { toAutoSettings, activeImageId, withTimeout } from "../../helpers/light-panel.helpers"
import { errorMessage } from "@/core/helpers/error-message.helpers"

export function LightPanel(): React.JSX.Element {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [curveOpen, setCurveOpen] = useState(false)
  const curveId = useId()
  const curveEdited = useEditorStore(s => !isToneCurveIdentity(s.editSettings.toneCurve))
  // Read at render: the layout itself switches on the same query (the `md` variant).
  const desktop = window.matchMedia(DESKTOP_QUERY).matches

  // Heuristic + model (training/auto-enhance-cnn/README.md), blended per parameter by how reliable the model is,
  // then applied once: a single "Auto Enhance" history entry, so one undo takes the whole Auto back.
  /** Runs Auto: the histogram estimate blended with the CNN (when it answers in time), animated into one undo step. */
  const handleAuto = async (): Promise<void> => {
    setBusy(true)
    try {
      const startedFor = activeImageId()
      const imageData = await sampleActiveImageData()
      if (!imageData) {
        toast({
          type: "warning",
          title: t("develop.light-panel.auto-enhance-unavailable"),
          description: t("common.could-not-load")
        })
        return
      }
      const heuristic = computeAutoEnhance(imageData)
      const cnn = await withTimeout(computeAutoEnhanceCNN(imageData), CNN_TIMEOUT_MS)
      // The user may have switched photos while the model ran.
      if (activeImageId() !== startedFor) return
      await animateAutoEnhance(toAutoSettings(blendAutoEnhance(heuristic, cnn)))
    } catch (err) {
      toast({ type: "error", title: t("develop.light-panel.auto-enhance-failed"), description: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PanelActions
        panel="light"
        leading={
          <Button
            variant="text"
            size="small"
            className="h-6 px-1.5 text-xs"
            loading={busy}
            onClick={() => void handleAuto()}
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            {t("develop.light-panel.auto")}
          </Button>
        }
      >
        <Button
          variant="text"
          size="small"
          className={cn("h-6 px-1.5 text-xs", curveOpen && "bg-surface-3 text-foreground")}
          // Desktop opens the editor inline (a toggle); the phone switches to Curve mode, the graph over the photo.
          aria-pressed={desktop ? curveOpen : undefined}
          aria-expanded={desktop ? curveOpen : undefined}
          aria-controls={desktop && curveOpen ? curveId : undefined}
          onClick={() => {
            if (desktop) setCurveOpen(o => !o)
            else useDevelopUiStore.getState().setMobileChrome({ mobileCurve: "rgb" })
          }}
        >
          <Spline className="h-3.5 w-3.5" aria-hidden="true" />
          {t("develop.curve.button")}
          {curveEdited ? (
            <>
              <span aria-hidden="true" className="size-1.5 rounded-full bg-foreground" />
              <span className="sr-only">({t("develop.curve.edited")})</span>
            </>
          ) : null}
        </Button>
      </PanelActions>
      {curveOpen ? <ToneCurveEditor id={curveId} /> : null}
      {Object.entries(LIGHT_PARAMS).map(([path, meta]) => (
        <AdjustmentSlider key={path} label={labelOf(t, meta.label)} path={path} meta={meta} />
      ))}
    </div>
  )
}
