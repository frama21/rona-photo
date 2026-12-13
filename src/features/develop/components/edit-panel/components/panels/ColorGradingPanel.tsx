import { useState } from "react"
import { labelOf } from "../../../../helpers"
import type { ToneWheel } from "@/shared/entities/edit-settings"
import { Button, ChipTabs } from "@/shared/components/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { ColorWheel } from "../ColorWheel"
import { HUE_TRACK_GRADIENT } from "@/features/develop/components/edit-panel/constants/color-wheel.constants"
import { cn } from "@/shared/helpers"
import { ResetPanelButton } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores"
import {
  BLENDING_META,
  BALANCE_META,
  HUE_META,
  SAT_META,
  LUM_META,
  ZONE_ICON_CLASS,
  ZONES
} from "../../constants/color-grading-panel.constants"
import type { GradingZone as Zone } from "../../types"

function GradingWheel(
  props: Readonly<{
    zone: Zone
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
 * A zone's tab icon (DS GraphEditor `cs-zone`): 20 px, ringed when chosen.
 * @param props - The zone and whether it is chosen.
 * @returns The icon.
 */
function ZoneIcon(props: Readonly<{ zone: Zone; on: boolean }>): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-5 rounded-full",
        ZONE_ICON_CLASS[props.zone],
        props.on && "outline-2 outline-offset-2 outline-foreground"
      )}
    />
  )
}

/**
 * Blending and Balance shape the three tonal zones only; Global is full weight, so they are hidden there (Lightroom).
 * @param props - The zone shown.
 * @returns The two sliders, or nothing for Global.
 */
function SharedSliders(props: Readonly<{ zone: Zone }>): React.JSX.Element | null {
  const t = useT()
  if (props.zone === "global") return null
  return (
    <>
      <AdjustmentSlider label={t("common.blending")} path="colorGrading.blending" meta={BLENDING_META} />
      <AdjustmentSlider label={t("common.balance")} path="colorGrading.balance" meta={BALANCE_META} />
    </>
  )
}

/**
 * Mobile Grading (Lightroom-style, opened from Color): Shadows / Midtones / Highlights | Global icon tabs with Done in the
 * header, one big wheel for the chosen zone with no title (the chip names it), then that zone's Hue / Saturation /
 * Luminance and the shared Blending / Balance as full slider rows. Wheel and sliders edit the same values.
 */
function MobileGrading(props: Readonly<{ onDone: () => void }>): React.JSX.Element {
  const t = useT()
  const [zone, setZone] = useState<Zone>("midtones")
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
      value={zone}
      onValueChange={v => setZone(v as Zone)}
      trailing={done}
      tabs={ZONES.map(z => {
        const zoneLabel = labelOf(t, z.label)
        return {
          value: z.key,
          label: zoneLabel,
          icon: <ZoneIcon zone={z.key} on={z.key === zone} />,
          separatorBefore: z.key === "global",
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
              <SharedSliders zone={z.key} />
            </div>
          )
        }
      })}
    />
  )
}

export function ColorGradingPanel(props: Readonly<{ compact?: boolean; onDone?: () => void }>): React.JSX.Element {
  const t = useT()
  const [zone, setZone] = useState<Zone>("midtones")
  if (props.onDone) return <MobileGrading onDone={props.onDone} />

  // One wheel at a time behind the zone icons (Lightroom's row): four wheels do not fit a 280 px panel or a phone sheet.
  return (
    <ChipTabs
      aria-label={t("develop.panel-registry.grading")}
      value={zone}
      onValueChange={v => setZone(v as Zone)}
      keepScroll
      trailing={<ResetPanelButton panel="colorGrading" />}
      tabs={ZONES.map(z => {
        const zoneLabel = labelOf(t, z.label)
        return {
          value: z.key,
          label: zoneLabel,
          icon: <ZoneIcon zone={z.key} on={z.key === zone} />,
          separatorBefore: z.key === "global",
          content: (
            <div>
              <div className="mt-2 flex justify-center">
                <GradingWheel zone={z.key} label={zoneLabel} />
              </div>
              <div className="mt-3">
                <SharedSliders zone={z.key} />
              </div>
            </div>
          )
        }
      })}
    />
  )
}
