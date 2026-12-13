import { labelOf } from "../../../../helpers/labels.helpers"
import { useState } from "react"
import type { ToneWheel } from "@/shared/entities/edit-settings"
import { Button, ChipTabs, Tabs, TabsList, TabsTrigger } from "@/shared/components/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { ColorWheel } from "../ColorWheel"
import { HUE_TRACK_GRADIENT } from "@/features/develop/components/edit-panel/constants/color-wheel.constants"
import { ResetPanelButton } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"
import {
  BLENDING_META,
  BALANCE_META,
  HUE_META,
  SAT_META,
  LUM_META,
  ZONES
} from "../../constants/color-grading-panel.constants"

function GradingWheel(
  props: Readonly<{
    zone: "shadows" | "midtones" | "highlights"
    label: string
    size?: number
    bare?: boolean
  }>
): React.JSX.Element {
  const { zone, label, size, bare } = props
  const value = useEditorStore(s => s.editSettings.colorGrading[zone])
  return (
    <ColorWheel
      label={label}
      size={size}
      bare={bare}
      value={value}
      onChange={(v: ToneWheel) => useEditorStore.getState().setAdjustment(`colorGrading.${zone}`, v)}
      onCommit={() => useEditorStore.getState().commitHistory("Color Grading")}
    />
  )
}

/**
 * Mobile Grading (Lightroom-style, opened from Color): Shadows / Midtones / Highlights chips with Done in the
 * header, one big wheel for the chosen zone with no title (the chip names it), then that zone's Hue / Saturation /
 * Luminance and the shared Blending / Balance as full slider rows. Wheel and sliders edit the same values.
 */
function MobileGrading(props: Readonly<{ onDone: () => void }>): React.JSX.Element {
  const t = useT()
  // Reset + Done: the same trailing pair as Color Mix.
  const done = (
    <>
      <ResetPanelButton panel="colorGrading" className="shrink-0 pointer-coarse:size-8" />
      <Button
        variant="text"
        size="small"
        className="shrink-0 font-medium pointer-coarse:px-1.5"
        onClick={props.onDone}
      >
        {t("common.done")}
      </Button>
    </>
  )
  return (
    <ChipTabs
      aria-label={t("develop.panel-registry.grading")}
      defaultValue="midtones"
      trailing={done}
      tabs={ZONES.map(z => {
        const zoneLabel = labelOf(t, z.label)
        return {
          value: z.key,
          label: zoneLabel,
          content: (
            <div>
              <div className="flex justify-center py-1">
                <GradingWheel zone={z.key} label={zoneLabel} size={168} bare />
              </div>
              <AdjustmentSlider
                label={labelOf(t, "Hue")}
                historyLabel={`${z.label} Hue`}
                path={`colorGrading.${z.key}.hue`}
                meta={HUE_META}
                trackGradient={HUE_TRACK_GRADIENT}
              />
              <AdjustmentSlider
                label={labelOf(t, "Saturation")}
                historyLabel={`${z.label} Saturation`}
                path={`colorGrading.${z.key}.sat`}
                meta={SAT_META}
              />
              <AdjustmentSlider
                label={labelOf(t, "Luminance")}
                historyLabel={`${z.label} Luminance`}
                path={`colorGrading.${z.key}.lum`}
                meta={LUM_META}
              />
              <AdjustmentSlider label={t("common.blending")} path="colorGrading.blending" meta={BLENDING_META} />
              <AdjustmentSlider label={t("common.balance")} path="colorGrading.balance" meta={BALANCE_META} />
            </div>
          )
        }
      })}
    />
  )
}

export function ColorGradingPanel(props: Readonly<{ compact?: boolean; onDone?: () => void }>): React.JSX.Element {
  const t = useT()

  const { onDone } = props
  const [zone, setZone] = useState<(typeof ZONES)[number]["key"]>("midtones")
  if (onDone) return <MobileGrading onDone={onDone} />

  const sliders = (
    <div className="mt-3">
      <AdjustmentSlider label={t("common.blending")} path="colorGrading.blending" meta={BLENDING_META} />
      <AdjustmentSlider label={t("common.balance")} path="colorGrading.balance" meta={BALANCE_META} />
    </div>
  )

  // One wheel at a time behind Shadows/Midtones/Highlights tabs: three wheels do not fit a 280 px panel or a phone sheet.
  return (
    <div>
      {/* The reset shares the zone tabs' row (the sub-group's header row) instead of a row of its own. */}
      <div className="flex items-center gap-1">
        <Tabs value={zone} onValueChange={v => setZone(v as typeof zone)} className="min-w-0 flex-1">
          <TabsList className="grid w-full grid-cols-3">
            {ZONES.map(z => (
              <TabsTrigger key={z.key} value={z.key} className="text-xs">
                {labelOf(t, z.label)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <ResetPanelButton panel="colorGrading" />
      </div>
      <div className="mt-3 flex justify-center">
        <GradingWheel key={zone} zone={zone} label={labelOf(t, ZONES.find(z => z.key === zone)!.label)} />
      </div>
      {sliders}
    </div>
  )
}
