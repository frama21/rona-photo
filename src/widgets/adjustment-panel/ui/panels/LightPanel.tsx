import { useState } from "react"
import { Loader2, WandSparkles } from "lucide-react"
import { useAppStore } from "@app/store"
import { LIGHT_PARAMS } from "@entities/adjustment"
import { computeAutoEnhance } from "@features/ai-enhance"
import { Button, toast } from "@shared/ui"
import { sampleActiveImageData } from "../../lib/sample-image-data"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions } from "./PanelChrome"

export function LightPanel(props: { compact?: boolean }): React.JSX.Element {
  const { compact } = props
  const [busy, setBusy] = useState(false)

  const handleAuto = async (): Promise<void> => {
    setBusy(true)
    try {
      const imageData = await sampleActiveImageData()
      if (!imageData) {
        toast({ type: "warning", title: "Auto enhance unavailable", description: "Could not load image pixels." })
        return
      }
      const result = computeAutoEnhance(imageData)
      useAppStore.getState().editor.applyAutoEnhance(result)
    } catch {
      toast({ type: "error", title: "Auto enhance failed" })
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
          Auto
        </Button>
      </PanelActions>
      {Object.entries(LIGHT_PARAMS).map(([path, meta]) => (
        <AdjustmentSlider key={path} label={meta.label} path={path} meta={meta} compact={compact} />
      ))}
    </div>
  )
}
