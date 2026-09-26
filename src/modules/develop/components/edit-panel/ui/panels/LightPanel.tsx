import { useT } from "@/shared/i18n"
import { labelOf } from "../../../../helpers/labels.helper"
import { useState } from "react"
import { Loader2, WandSparkles } from "lucide-react"
import { LIGHT_PARAMS } from "@/shared/entities/edit-settings"
import { computeAutoEnhance } from "@/core/ai/helpers/auto-enhance.helper"
import {
  animateAutoEnhance,
  blendAutoEnhance,
  computeAutoEnhanceCNN
} from "@/modules/develop/components/ai-enhance"
import { Button, toast } from "@/shared/components/ui"
import { sampleActiveImageData } from "../../helpers/sample-image-data.helper"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { ProfileSelector } from "../ProfileSelector"
import { PanelActions } from "./PanelChrome"
import { CNN_TIMEOUT_MS } from "../../constants/light-panel.constant"
import { toAutoSettings, activeImageId, withTimeout } from "../../helpers/light-panel.helper"

export function LightPanel(): React.JSX.Element {
  const t = useT()
  const [busy, setBusy] = useState(false)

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
    } catch {
      toast({ type: "error", title: t("develop.light-panel.auto-enhance-failed") })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PanelActions panel="light">
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-xs"
          disabled={busy}
          onClick={() => void handleAuto()}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <WandSparkles className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {t("develop.light-panel.auto")}
        </Button>
      </PanelActions>
      <ProfileSelector />
      {Object.entries(LIGHT_PARAMS).map(([path, meta]) => (
        <AdjustmentSlider key={path} label={labelOf(t, meta.label)} path={path} meta={meta} />
      ))}
    </div>
  )
}
