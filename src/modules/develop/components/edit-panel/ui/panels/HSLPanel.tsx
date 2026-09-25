import { useT } from "@/shared/i18n"
import { labelOf } from "../../../../helpers/labels.helper"
import { COLOR_RANGES, type ColorRange, type ParamMeta } from "@/shared/entities/edit-settings"
import { Button, ChipTabs, Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { ResetPanelButton } from "./PanelChrome"

/* Inline hsl() allowed for these 8 color-range swatches (see slice rules). */
const SWATCH_COLORS: Record<ColorRange, string> = {
  red: "hsl(0 72% 51%)",
  orange: "hsl(28 85% 52%)",
  yellow: "hsl(52 90% 50%)",
  green: "hsl(120 55% 42%)",
  aqua: "hsl(180 60% 45%)",
  blue: "hsl(220 75% 55%)",
  purple: "hsl(275 65% 55%)",
  magenta: "hsl(315 70% 52%)"
}

const CHANNELS = [
  { key: "hue", label: "Hue" },
  { key: "sat", label: "Saturation" },
  { key: "lum", label: "Luminance" }
] as const

/**
 * Upper-cases the first letter.
 * @param s - The text.
 * @returns The capitalised text.
 */
function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

const RANGE_META: ParamMeta = {
  label: "Range",
  min: -100,
  max: 100,
  step: 1,
  decimals: 0,
  defaultValue: 0
}

function RangeRow(props: {
  range: ColorRange
  channel: "hue" | "sat" | "lum"
  channelLabel: string
}): React.JSX.Element {
  const { range, channel, channelLabel } = props
  return (
    <AdjustmentSlider
      label={capitalize(range)}
      historyLabel={`${capitalize(range)} ${channelLabel}`}
      path={`hsl.${range}.${channel}`}
      meta={RANGE_META}
      leading={
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: SWATCH_COLORS[range] }}
        />
      }
    />
  )
}

export function HSLPanel(props: { onDone?: () => void } = {}): React.JSX.Element {
  const t = useT()
  // Mobile Color Mix (opened from Color): the channel chips share the header row with reset and Done.
  if (props.onDone) {
    return (
      <ChipTabs
        aria-label={t("develop.panel-registry.color-mix")}
        trailing={
          <>
            <ResetPanelButton panel="hsl" className="shrink-0 pointer-coarse:size-8" />
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 font-medium pointer-coarse:px-1.5"
              onClick={props.onDone}
            >
              {t("common.done")}
            </Button>
          </>
        }
        tabs={CHANNELS.map(c => ({
          value: c.key,
          label: labelOf(t, c.label),
          content: (
            <div>
              {COLOR_RANGES.map(range => (
                <RangeRow key={range} range={range} channel={c.key} channelLabel={labelOf(t, c.label)} />
              ))}
            </div>
          )
        }))}
      />
    )
  }
  // B&W lives with the other global colour controls now (ColorPanel, beside
  // Auto WB); this panel is the HSL mixer only. When B&W is on the mixer's
  // Luminance channel drives the monochrome conversion, as before.
  return (
    <div>
      <div className="mb-1.5 flex justify-end">
        <ResetPanelButton panel="hsl" />
      </div>
      <Tabs defaultValue="hue">
        <TabsList className="grid h-7 w-full grid-cols-3">
          {CHANNELS.map(c => (
            <TabsTrigger key={c.key} value={c.key} className="h-6 text-xs">
              {labelOf(t, c.label)}
            </TabsTrigger>
          ))}
        </TabsList>
        {CHANNELS.map(c => (
          <TabsContent key={c.key} value={c.key} className="mt-2 space-y-0.5">
            {COLOR_RANGES.map(range => (
              <RangeRow key={range} range={range} channel={c.key} channelLabel={labelOf(t, c.label)} />
            ))}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
