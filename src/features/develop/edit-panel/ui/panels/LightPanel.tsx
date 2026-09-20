import { useT } from "@shared/i18n"
import { labelOf } from "../../../lib/labels"
import { useState } from "react"
import { Loader2, WandSparkles } from "lucide-react"
import { useAppStore } from "@shared/store"
import { LIGHT_PARAMS } from "@engine/domain/edit-settings"
import { applyAutoEnhanceCNNResult, computeAutoEnhance, computeAutoEnhanceCNN } from "@features/ai"
import { Button, toast } from "@shared/ui"
import { sampleActiveImageData } from "../../lib/sample-image-data"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions } from "./PanelChrome"

function activeImageId(): string | null {
  const s = useAppStore.getState()
  return s.editor.editingImageId ?? s.catalog.activeImageId
}

/**
 * Refines the just-applied heuristic with the Auto-Enhance CNN in the
 * background (docs/AUTO_ENHANCE_CNN_PROPOSAL.md §6) — non-blocking, and
 * silent on any failure: `computeAutoEnhanceCNN` never throws, and a missing
 * model file is the common case until it's deployed, not an error to surface.
 */
async function refineWithCNN(imageData: ImageData): Promise<void> {
  const startedFor = activeImageId()
  const refined = await computeAutoEnhanceCNN(imageData)
  if (!refined) return
  // The user may have switched images while inference ran; only apply if
  // we're still looking at the same one.
  if (activeImageId() !== startedFor) return
  await applyAutoEnhanceCNNResult(refined)
}

export function LightPanel(props: { compact?: boolean }): React.JSX.Element {
  const t = useT()
  const { compact } = props
  const [busy, setBusy] = useState(false)

  const handleAuto = async (): Promise<void> => {
    setBusy(true)
    let imageData: ImageData | null = null
    try {
      imageData = await sampleActiveImageData()
      if (!imageData) {
        toast({
          type: "warning",
          title: t("develop.light-panel.auto-enhance-unavailable"),
          description: t("common.could-not-load")
        })
        return
      }
      useAppStore.getState().editor.applyAutoEnhance(computeAutoEnhance(imageData))
    } catch {
      toast({ type: "error", title: t("develop.light-panel.auto-enhance-failed") })
      return
    } finally {
      setBusy(false)
    }
    if (imageData) void refineWithCNN(imageData)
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
        <AdjustmentSlider key={path} label={labelOf(t, meta.label)} path={path} meta={meta} compact={compact} />
      ))}
    </div>
  )
}
