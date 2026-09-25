import { useT } from "@/shared/i18n"
import { labelOf } from "../../../../helpers/labels.helper"
import { useState } from "react"
import { Loader2, WandSparkles } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { COLOR_PARAMS, LIGHT_PARAMS } from "@/shared/entities/edit-settings"
import type { EditSettings, ParamMeta } from "@/shared/entities/edit-settings"
import { computeAutoEnhance } from "@/core/ai/helpers/auto-enhance.helper"
import {
  animateAutoEnhance,
  blendAutoEnhance,
  computeAutoEnhanceCNN
} from "@/modules/develop/components/ai-enhance"
import { snap } from "@/shared/helpers/slider-model.helper"
import { Button, toast } from "@/shared/components/ui"
import { sampleActiveImageData } from "../../helpers/sample-image-data.helper"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions } from "./PanelChrome"
import { useEditorStore } from "../../../../stores/editor.store"

/** Lightroom's Auto scope: every Light slider plus Vibrance and Saturation — never white balance or other panels. */
const AUTO_PARAMS: Record<string, ParamMeta> = {
  ...LIGHT_PARAMS,
  vibrance: COLOR_PARAMS.vibrance,
  saturation: COLOR_PARAMS.saturation
}

/** How long Auto waits for the model (first run also downloads it) before settling for the heuristic alone. */
const CNN_TIMEOUT_MS = 4000

/**
 * Cuts an Auto result down to AUTO_PARAMS (the heuristic and the model also estimate white balance) and snaps each
 * value to its slider's range and step, so Auto never leaves a value like -0.087 that reads "0" yet shows a reset.
 * @param settings - The Auto estimate.
 * @returns The values Auto may set.
 */
export function toAutoSettings(settings: Partial<EditSettings>): Partial<EditSettings> {
  const out: Record<string, number> = {}
  for (const [key, meta] of Object.entries(AUTO_PARAMS)) {
    const value = (settings as Record<string, unknown>)[key]
    const snapped = typeof value === "number" ? snap(value, meta) : null
    if (snapped !== null) out[key] = snapped
  }
  return out as Partial<EditSettings>
}

/**
 * The photo being edited (or the active one).
 * @returns Its id, or null.
 */
function activeImageId(): string | null {
  const s = useAppStore.getState()
  return useEditorStore.getState().editingImageId ?? s.catalog.activeImageId
}

/**
 * Resolves null when a promise takes longer than `ms`.
 * @param promise - The promise.
 * @param ms - The time limit.
 * @returns The result, or null on timeout.
 */
const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([promise, new Promise<null>(resolve => window.setTimeout(() => resolve(null), ms))])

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
      {Object.entries(LIGHT_PARAMS).map(([path, meta]) => (
        <AdjustmentSlider key={path} label={labelOf(t, meta.label)} path={path} meta={meta} />
      ))}
    </div>
  )
}
