import { useT } from "@shared/i18n"
import { labelOf } from "../../../lib/labels"
import { COLOR_RANGES, type ColorRange, type ParamMeta } from "@engine/domain/edit-settings"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@shared/ui"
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
    <div className="flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: SWATCH_COLORS[range] }}
      />
      <div className="min-w-0 flex-1">
        <AdjustmentSlider
          label={capitalize(range)}
          historyLabel={`${capitalize(range)} ${channelLabel}`}
          path={`hsl.${range}.${channel}`}
          meta={RANGE_META}
          compact
        />
      </div>
    </div>
  )
}

export function HSLPanel(): React.JSX.Element {
  const t = useT()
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
