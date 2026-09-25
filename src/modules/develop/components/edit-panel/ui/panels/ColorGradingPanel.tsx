import { labelOf } from "../../../../helpers/labels.helper"
import { useState } from "react"
import type { ParamMeta, ToneWheel } from "@/shared/entities/edit-settings"
import { Button, ChipTabs, Tabs, TabsList, TabsTrigger } from "@/shared/components/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { ColorWheel, HUE_TRACK_GRADIENT } from "../ColorWheel"
import { PanelActions, ResetPanelButton } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"

const BLENDING_META: ParamMeta = {
  label: "Blending",
  min: 0,
  max: 100,
  step: 1,
  decimals: 0,
  defaultValue: 50
}
const BALANCE_META: ParamMeta = {
  label: "Balance",
  min: -100,
  max: 100,
  step: 1,
  decimals: 0,
  defaultValue: 0
}

const HUE_META: ParamMeta = { label: "Hue", min: 0, max: 360, step: 1, decimals: 0, defaultValue: 0 }
const SAT_META: ParamMeta = { label: "Saturation", min: 0, max: 100, step: 1, decimals: 0, defaultValue: 0 }
const LUM_META: ParamMeta = { label: "Luminance", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 }

const ZONES = [
  { key: "shadows", label: "Shadows" },
  { key: "midtones", label: "Midtones" },
  { key: "highlights", label: "Highlights" }
] as const

function GradingWheel(props: {
  zone: "shadows" | "midtones" | "highlights"
  label: string
  size?: number
  bare?: boolean
}): React.JSX.Element {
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
function MobileGrading(props: { onDone: () => void }): React.JSX.Element {
  const t = useT()
  // Reset + Done: the same trailing pair as Color Mix.
  const done = (
    <>
      <ResetPanelButton panel="colorGrading" className="shrink-0 pointer-coarse:size-8" />
      <Button
        variant="ghost"
        size="sm"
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

export function ColorGradingPanel(props: { compact?: boolean; onDone?: () => void }): React.JSX.Element {
  const t = useT()

  const { compact, onDone } = props
  const [zone, setZone] = useState<(typeof ZONES)[number]["key"]>("midtones")
  if (onDone) return <MobileGrading onDone={onDone} />

  const sliders = (
    <div className="mt-3">
      <AdjustmentSlider label={t("common.blending")} path="colorGrading.blending" meta={BLENDING_META} />
      <AdjustmentSlider label={t("common.balance")} path="colorGrading.balance" meta={BALANCE_META} />
    </div>
  )

  // Mobile: one wheel at a time behind Shadows/Midtones/Highlights tabs — three
  // stacked wheels are unusable in a narrow sheet.
  if (compact) {
    return (
      <div>
        <PanelActions panel="colorGrading" />
        <Tabs value={zone} onValueChange={v => setZone(v as typeof zone)}>
          <TabsList className="grid w-full grid-cols-3">
            {ZONES.map(z => (
              <TabsTrigger key={z.key} value={z.key} className="text-xs">
                {labelOf(t, z.label)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="mt-3 flex justify-center">
          <GradingWheel key={zone} zone={zone} label={labelOf(t, ZONES.find(z => z.key === zone)!.label)} />
        </div>
        {sliders}
      </div>
    )
  }

  return (
    <div>
      <PanelActions panel="colorGrading" />
      <div className="grid grid-cols-3 gap-2">
        {ZONES.map(z => (
          <GradingWheel key={z.key} zone={z.key} label={labelOf(t, z.label)} />
        ))}
      </div>
      {sliders}
    </div>
  )
}
