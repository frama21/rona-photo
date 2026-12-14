import { memo, useMemo } from "react"
import { NumberField, Slider, SliderField } from "@/shared/components/ui"
import { cn, formatNumber, formatSigned } from "@/shared/helpers"
import { useLocale, useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores"
// The develop hooks barrel reaches back here through the panels (useWarmPanels), so this takes the shared hook.
import { useScrubPair } from "@/shared/hooks"
import { getByPath } from "@/features/develop/components/edit-panel/helpers/adjustment-slider.helpers"
import type { AdjustmentSliderProps } from "@/features/develop/components/edit-panel/types"
import { POS_MAX } from "@/features/develop/components/edit-panel/constants/adjustment-slider.constants"

export const AdjustmentSlider = memo(function AdjustmentSlider(props: AdjustmentSliderProps): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const { beginInteraction, endInteraction } = useEditorStore.getState()
  const scrub = useScrubPair(beginInteraction, endInteraction)

  const { label, path, meta, historyLabel, trackGradient, leading, display, curve, disabled } = props
  const value = useEditorStore(s => getByPath(s.editSettings, path))
  /**
   * What the row shows for a stored value.
   * @param v - The stored value.
   * @returns The shown value.
   */
  const shown = (v: number): number => (display ? display.toDisplay(v) : v)
  const modified = !disabled && value !== meta.defaultValue
  const lo = display?.min ?? meta.min
  const hi = display?.max ?? meta.max
  /**
   * Track position (0-1000) of a stored value; identity when the track is linear.
   * @param v - The stored value.
   * @returns The track position.
   */
  const toPos = (v: number): number =>
    curve === "log" ? (Math.log(Math.max(shown(v), lo) / lo) / Math.log(hi / lo)) * POS_MAX : v
  /**
   * Stored value for a track position.
   * @param p - The track position.
   * @returns The stored value.
   */
  const fromPos = (p: number): number => {
    if (curve !== "log") return p
    const k = Math.round((lo * Math.pow(hi / lo, p / POS_MAX)) / meta.step) * meta.step
    return display ? display.fromDisplay(k) : Math.min(meta.max, Math.max(meta.min, k))
  }
  // The row re-renders on every tick of a drag; the labels only depend on the language and the row, so format them once.
  const resetLabel = useMemo(() => t("develop.adjustment-slider.reset", { label }), [t, label])
  const valueLabel = useMemo(() => t("develop.adjustment-slider.value", { label }), [t, label])
  const commitLabel = historyLabel ?? label

  /**
   * Live-updates the setting while the slider moves.
   * @param v - The value.
   */
  const setAdjustment = (v: number): void => {
    useEditorStore.getState().setAdjustment(path, v)
  }

  /**
   * Records the change as one undo step.
   * @param v - The committed value.
   */
  const commit = (v: number): void => {
    useEditorStore.getState().commitHistory(`${commitLabel} ${formatSigned(shown(v), meta.decimals)}`)
  }

  /** Returns the setting to its default (one undo step). */
  const reset = (): void => {
    const editor = useEditorStore.getState()
    editor.setAdjustment(path, meta.defaultValue)
    editor.commitHistory(`Reset ${commitLabel}`)
  }

  return (
    <SliderField
      label={label}
      leading={leading}
      modified={modified}
      onReset={reset}
      resetLabel={resetLabel}
      value={
        <NumberField
          aria-label={valueLabel}
          disabled={disabled}
          value={shown(value)}
          min={display?.min ?? meta.min}
          max={display?.max ?? meta.max}
          step={meta.step}
          decimals={meta.decimals}
          signed={meta.min < 0}
          className={cn(
            "relative z-10 -mr-1 w-14 text-[13px] transition-colors duration-(--dur-base)",
            modified ? "text-foreground" : "text-muted-foreground"
          )}
          onScrubChange={scrub}
          onValueChange={d => setAdjustment(display ? display.fromDisplay(d) : d)}
          onValueCommit={d => commit(display ? display.fromDisplay(d) : d)}
        />
      }
    >
      <div className="relative">
        {trackGradient ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1.5 top-1/2 h-1 -translate-y-1/2 rounded-full opacity-70"
            style={{ background: trackGradient }}
          />
        ) : null}
        <Slider
          aria-label={label}
          disabled={disabled}
          min={curve === "log" ? 0 : meta.min}
          max={curve === "log" ? POS_MAX : meta.max}
          step={curve === "log" ? 1 : meta.step}
          value={[toPos(value)]}
          // A gradient track (temp/tint) already shows direction; elsewhere the fill grows from the neutral value.
          origin={toPos(meta.defaultValue)}
          fill={!trackGradient}
          // Same text as the number box, also when the track position is not the value itself.
          valueText={p => {
            // At rest the track sits on the stored value itself (a log position rounds), so read that, not a rounded one.
            const v = shown(Math.abs(p - toPos(value)) < 1e-6 ? value : fromPos(p))
            const text =
              meta.min < 0 ? formatSigned(v, meta.decimals, locale) : formatNumber(v, locale, meta.decimals)
            return text + (meta.unit ? ` ${meta.unit}` : "")
          }}
          onScrubChange={scrub}
          onValueChange={([p]) => setAdjustment(fromPos(p))}
          onValueCommit={([p]) => commit(fromPos(p))}
          trackClassName={trackGradient ? "bg-transparent" : undefined}
        />
      </div>
    </SliderField>
  )
})
