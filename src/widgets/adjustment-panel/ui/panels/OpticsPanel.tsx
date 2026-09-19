import { useState } from "react"
import { Loader2, Wand2 } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ParamMeta } from "@engine/domain/edit-settings"
import { estimateChromaticAberration } from "@features/ai-enhance"
import { Button, Label, Switch, toast } from "@shared/ui"
import { cn } from "@shared/lib/cn"
import { sampleActiveImageData } from "../../lib/sample-image-data"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { GroupHeading, PanelActions, PanelCaption } from "./PanelChrome"

function meta(label: string, min: number, max: number, defaultValue = 0): ParamMeta {
  return { label, min, max, step: 1, decimals: 0, defaultValue }
}

/**
 * Greys out and fully deactivates a slider group when its switch is off.
 * `inert` (React 19) removes the Radix thumbs from pointer *and* keyboard
 * reach, so a disabled group cannot be changed by tabbing into it.
 */
function SliderGroup(props: {
  enabled: boolean
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  const { enabled, children, className } = props
  return (
    <div inert={!enabled} className={cn(!enabled && "opacity-50", className)}>
      {children}
    </div>
  )
}

export function OpticsPanel(props: { compact?: boolean }): React.JSX.Element {
  const { compact } = props
  const lensEnabled = useAppStore(s => s.editor.editSettings.lensProfile.enabled)
  const defringeEnabled = useAppStore(s => s.editor.editSettings.defringe.enabled)
  const [caBusy, setCaBusy] = useState(false)

  const setSwitch = (path: string, checked: boolean, label: string): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment(path, checked)
    editor.commitHistory(`${label} ${checked ? "On" : "Off"}`)
  }

  /**
   * One-click CA removal: estimate lateral CA (caRed/caBlue), enable the lens
   * corrections, and turn on defringe to clean up residual purple/green fringe.
   * The estimate is conservative — fine-tune with the CA Red/Blue sliders below.
   */
  const handleRemoveCa = async (): Promise<void> => {
    setCaBusy(true)
    try {
      const imageData = await sampleActiveImageData()
      if (!imageData) {
        toast({ type: "warning", title: "Remove CA unavailable", description: "Could not load image pixels." })
        return
      }
      const { caRed, caBlue } = estimateChromaticAberration(imageData)
      const { editor } = useAppStore.getState()
      const hadDefringe = editor.editSettings.defringe.amount
      editor.setAdjustment("lensProfile.enabled", true)
      editor.setAdjustment("lensProfile.caRed", caRed)
      editor.setAdjustment("lensProfile.caBlue", caBlue)
      editor.setAdjustment("defringe.enabled", true)
      if (hadDefringe === 0) editor.setAdjustment("defringe.amount", 60)
      editor.commitHistory("Remove Chromatic Aberration")
      toast({ type: "success", title: "Chromatic aberration removed", description: `CA R ${caRed} · B ${caBlue}` })
    } catch {
      toast({ type: "error", title: "Remove chromatic aberration failed" })
    } finally {
      setCaBusy(false)
    }
  }

  return (
    <div>
      <PanelActions panel="optics" />
      <Button
        variant="outline"
        size="sm"
        className="mb-2 h-7 w-full text-xs"
        disabled={caBusy}
        onClick={() => void handleRemoveCa()}
      >
        {caBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        Remove Chromatic Aberration
      </Button>
      <div className="flex items-center gap-2">
        <Switch
          id="optics-lens-profile"
          checked={lensEnabled}
          onCheckedChange={v => setSwitch("lensProfile.enabled", v, "Lens Profile")}
        />
        <Label htmlFor="optics-lens-profile" className="text-xs">
          Lens Profile
        </Label>
      </div>
      <PanelCaption>
        {lensEnabled
          ? "Manual distortion, chromatic aberration and vignetting correction. Automatic per-lens profiles are planned."
          : "Enable Lens Profile to apply corrections."}
      </PanelCaption>
      <SliderGroup enabled={lensEnabled} className="mt-2">
        <AdjustmentSlider
          label="Distortion"
          path="lensProfile.distortion"
          meta={meta("Distortion", -100, 100)}
          compact={compact}
        />
        <AdjustmentSlider
          label="CA Red"
          path="lensProfile.caRed"
          meta={meta("CA Red", -100, 100)}
          compact={compact}
        />
        <AdjustmentSlider
          label="CA Blue"
          path="lensProfile.caBlue"
          meta={meta("CA Blue", -100, 100)}
          compact={compact}
        />
        <AdjustmentSlider
          label="Vignetting"
          historyLabel="Vignetting Correction"
          path="lensProfile.vignetteAmount"
          meta={meta("Vignetting", -100, 100)}
          compact={compact}
        />
        <AdjustmentSlider
          label="Vignetting Mid"
          historyLabel="Vignetting Midpoint"
          path="lensProfile.vignetteMidpoint"
          meta={meta("Vignetting Mid", 0, 100, 50)}
          compact={compact}
        />
      </SliderGroup>
      <GroupHeading>Defringe</GroupHeading>
      <div className="flex items-center gap-2 pb-1">
        <Switch
          id="optics-defringe"
          checked={defringeEnabled}
          onCheckedChange={v => setSwitch("defringe.enabled", v, "Defringe")}
        />
        <Label htmlFor="optics-defringe" className="text-xs">
          Defringe
        </Label>
      </div>
      <SliderGroup enabled={defringeEnabled}>
        <AdjustmentSlider
          label="Amount"
          historyLabel="Defringe Amount"
          path="defringe.amount"
          meta={meta("Amount", 0, 100)}
          compact={compact}
        />
      </SliderGroup>
      <PanelCaption>
        {defringeEnabled
          ? "Removes purple and green colour fringing along high-contrast edges. Hue-range controls are not exposed yet."
          : "Enable Defringe to remove purple/green colour fringing."}
      </PanelCaption>
    </div>
  )
}
