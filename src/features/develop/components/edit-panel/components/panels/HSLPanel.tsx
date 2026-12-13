import { useT } from "@/shared/i18n"
import { labelOf } from "../../../../helpers/labels.helpers"
import { COLOR_RANGES, type ColorRange } from "@/shared/entities/edit-settings"
import { Button, ChipTabs, Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { ResetPanelButton } from "./PanelChrome"
import { SWATCH_COLORS, CHANNELS, RANGE_META } from "../../constants/hsl-panel.constants"
import { capitalize } from "../../helpers/hsl-panel.helpers"

function RangeRow(
  props: Readonly<{
    range: ColorRange
    channel: "hue" | "sat" | "lum"
    channelLabel: string
  }>
): React.JSX.Element {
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
              variant="text"
              size="small"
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
      <Tabs defaultValue="hue">
        {/* The reset shares the channel tabs' row (the sub-group's header row) instead of a row of its own. */}
        <div className="flex items-center gap-1">
          <TabsList className="grid h-7 min-w-0 flex-1 grid-cols-3">
            {CHANNELS.map(c => (
              <TabsTrigger key={c.key} value={c.key} className="h-6 text-xs">
                {labelOf(t, c.label)}
              </TabsTrigger>
            ))}
          </TabsList>
          <ResetPanelButton panel="hsl" />
        </div>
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
