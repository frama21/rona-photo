import { useState } from "react"
import { useAppStore } from "@shared/store"
import type { ParamMeta, ToneWheel } from "@engine/domain/edit-settings"
import { Tabs, TabsList, TabsTrigger } from "@shared/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { ColorWheel } from "../ColorWheel"
import { PanelActions } from "./PanelChrome"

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

const ZONES = [
  { key: "shadows", label: "Shadows" },
  { key: "midtones", label: "Midtones" },
  { key: "highlights", label: "Highlights" }
] as const

function GradingWheel(props: { zone: "shadows" | "midtones" | "highlights"; label: string }): React.JSX.Element {
  const { zone, label } = props
  const value = useAppStore(s => s.editor.editSettings.colorGrading[zone])
  return (
    <ColorWheel
      label={label}
      value={value}
      onChange={(v: ToneWheel) => useAppStore.getState().editor.setAdjustment(`colorGrading.${zone}`, v)}
      onCommit={() => useAppStore.getState().editor.commitHistory("Color Grading")}
    />
  )
}

export function ColorGradingPanel(props: { compact?: boolean }): React.JSX.Element {
  const { compact } = props
  const [zone, setZone] = useState<(typeof ZONES)[number]["key"]>("midtones")

  const sliders = (
    <div className="mt-3">
      <AdjustmentSlider label="Blending" path="colorGrading.blending" meta={BLENDING_META} compact={compact} />
      <AdjustmentSlider label="Balance" path="colorGrading.balance" meta={BALANCE_META} compact={compact} />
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
                {z.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="mt-3 flex justify-center">
          <GradingWheel key={zone} zone={zone} label={ZONES.find(z => z.key === zone)!.label} />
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
          <GradingWheel key={z.key} zone={z.key} label={z.label} />
        ))}
      </div>
      {sliders}
    </div>
  )
}
