import { useState } from "react"
import { Zap } from "lucide-react"
import { estimateChromaticAberration } from "@/core/ai/helpers"
import { Button, Label, Switch, toast } from "@/shared/components/ui"
import { cn } from "@/shared/helpers"
import { sampleActiveImageData } from "../../helpers/sample-image-data.helpers"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelCaption, PanelSections } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores"
import { runForPhoto } from "../../../../helpers"
import { meta } from "../../helpers/optics-panel.helpers"
import { errorMessage } from "@/core/helpers"

/**
 * Greys out and fully deactivates a slider group when its switch is off.
 * `inert` (React 19) removes the Radix thumbs from pointer *and* keyboard
 * reach, so a disabled group cannot be changed by tabbing into it.
 */
function SliderGroup(
  props: Readonly<{
    enabled: boolean
    children: React.ReactNode
    className?: string
  }>
): React.JSX.Element {
  const { enabled, children, className } = props
  return (
    <div inert={!enabled} className={cn(!enabled && "opacity-50", className)}>
      {children}
    </div>
  )
}

/** `compact` (mobile) shows Lens / Defringe as chips instead of stacking them. */
export function OpticsPanel({ compact = false }: Readonly<{ compact?: boolean }>): React.JSX.Element {
  const t = useT()

  const lensEnabled = useEditorStore(s => s.editSettings.lensProfile.enabled)
  const defringeEnabled = useEditorStore(s => s.editSettings.defringe.enabled)
  const [caBusy, setCaBusy] = useState(false)

  /**
   * Toggles a boolean setting (one undo step).
   * @param path - The setting's dot-path.
   * @param checked - The new state.
   * @param label - The history label.
   */
  const setSwitch = (path: string, checked: boolean, label: string): void => {
    const editor = useEditorStore.getState()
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
      await runForPhoto(useEditorStore.getState().editingImageId, sampleActiveImageData, imageData => {
        if (!imageData) {
          toast({
            type: "warning",
            title: t("develop.optics-panel.remove-ca-unavailable"),
            description: t("common.could-not-load")
          })
          return
        }
        const { caRed, caBlue } = estimateChromaticAberration(imageData)
        const editor = useEditorStore.getState()
        const hadDefringe = editor.editSettings.defringe.amount
        editor.setAdjustment("lensProfile.enabled", true)
        editor.setAdjustment("lensProfile.caRed", caRed)
        editor.setAdjustment("lensProfile.caBlue", caBlue)
        editor.setAdjustment("defringe.enabled", true)
        if (hadDefringe === 0) editor.setAdjustment("defringe.amount", 60)
        editor.commitHistory("Remove Chromatic Aberration")
        toast({
          type: "success",
          title: t("develop.optics-panel.chromatic-aberration-removed"),
          description: t("develop.optics-panel.ca-summary", { red: caRed, blue: caBlue })
        })
      })
    } catch (err) {
      toast({
        type: "error",
        title: t("develop.optics-panel.remove-chromatic-aberration-failed"),
        description: errorMessage(err)
      })
    } finally {
      setCaBusy(false)
    }
  }

  const sections = [
    {
      value: "lens",
      label: t("develop.optics-panel.lens"),
      heading: false,
      content: (
        <>
          <Button
            variant="outlined"
            size="small"
            className="mb-2 h-7 w-full text-xs"
            loading={caBusy}
            onClick={() => void handleRemoveCa()}
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            {t("develop.optics-panel.remove-ca")}
          </Button>
          <div className="flex items-center justify-end gap-2">
            <Switch
              id="optics-lens-profile"
              checked={lensEnabled}
              onCheckedChange={v => setSwitch("lensProfile.enabled", v, "Lens Profile")}
            />
            <Label htmlFor="optics-lens-profile" className="text-xs">
              {t("develop.optics-panel.lens-profile")}
            </Label>
          </div>
          <PanelCaption>
            {lensEnabled ? t("develop.optics-panel.lens-note") : t("develop.optics-panel.lens-enable")}
          </PanelCaption>
          <SliderGroup enabled={lensEnabled} className="mt-2">
            <AdjustmentSlider
              label={t("common.distortion")}
              path="lensProfile.distortion"
              meta={meta("Distortion", -100, 100)}
            />
            <AdjustmentSlider
              label={t("common.ca-red")}
              path="lensProfile.caRed"
              meta={meta("CA Red", -100, 100)}
            />
            <AdjustmentSlider
              label={t("common.ca-blue")}
              path="lensProfile.caBlue"
              meta={meta("CA Blue", -100, 100)}
            />
            <AdjustmentSlider
              label={t("common.vignetting")}
              historyLabel="Vignetting Correction"
              path="lensProfile.vignetteAmount"
              meta={meta("Vignetting", -100, 100)}
            />
            <AdjustmentSlider
              label={t("common.vignetting-mid")}
              historyLabel="Vignetting Midpoint"
              path="lensProfile.vignetteMidpoint"
              meta={meta("Vignetting Mid", 0, 100, 50)}
            />
          </SliderGroup>
        </>
      )
    },
    {
      value: "defringe",
      label: t("develop.optics-panel.defringe"),
      content: (
        <>
          <div className="flex items-center justify-end gap-2 pb-1">
            <Switch
              id="optics-defringe"
              checked={defringeEnabled}
              onCheckedChange={v => setSwitch("defringe.enabled", v, "Defringe")}
            />
            <Label htmlFor="optics-defringe" className="text-xs">
              {t("develop.optics-panel.enabled")}
            </Label>
          </div>
          <SliderGroup enabled={defringeEnabled}>
            <AdjustmentSlider
              label={t("common.amount")}
              historyLabel="Defringe Amount"
              path="defringe.amount"
              meta={meta("Amount", 0, 100)}
            />
          </SliderGroup>
          <PanelCaption>
            {defringeEnabled ? t("develop.optics-panel.defringe-note") : t("develop.optics-panel.defringe-enable")}
          </PanelCaption>
        </>
      )
    }
  ]

  return (
    <div>
      <PanelSections sections={sections} compact={compact} label={t("develop.panel.optics")} panel="optics" />
    </div>
  )
}
