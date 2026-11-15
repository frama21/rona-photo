import { memo, useMemo } from "react"
import { NumberField, Slider, SliderField } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { formatSigned } from "@/shared/helpers/format.helper"
import { useLocale, useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { getByPath } from "@/modules/develop/components/edit-panel/helpers/adjustment-slider.helper"
import type { AdjustmentSliderProps } from "@/modules/develop/components/edit-panel/types/adjustment-slider.types"

export const AdjustmentSlider = memo(function AdjustmentSlider(props: AdjustmentSliderProps): React.JSX.Element {
  const t = useT()
  const locale = useLocale()

  const { label, path, meta, historyLabel, trackGradient, leading, display } = props
  const value = useEditorStore(s => getByPath(s.editSettings, path))
  /**
   * What the row shows for a stored value.
   * @param v - The stored value.
   * @returns The shown value.
   */
  const shown = (v: number): number => (display ? display.toDisplay(v) : v)
  const modified = value !== meta.defaultValue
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
          value={shown(value)}
          min={display?.min ?? meta.min}
          max={display?.max ?? meta.max}
          step={meta.step}
          decimals={meta.decimals}
          signed={meta.min < 0}
          className={cn(
            "relative z-10 w-14 text-[13px] transition-colors duration-(--dur-base)",
            modified ? "text-foreground" : "text-muted-foreground"
          )}
          onValueChange={d => setAdjustment(display ? display.fromDisplay(d) : d)}
          onValueCommit={d => commit(display ? display.fromDisplay(d) : d)}
        />
      }
    >
      <div className="relative">
        {trackGradient ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full opacity-70"
            style={{ background: trackGradient }}
          />
        ) : null}
        <Slider
          aria-label={label}
          min={meta.min}
          max={meta.max}
          step={meta.step}
          value={[value]}
          // A gradient track (temp/tint) already shows direction; elsewhere the fill grows from the neutral value.
          origin={meta.defaultValue}
          fill={!trackGradient}
          valueText={v => formatSigned(shown(v), meta.decimals, locale) + (meta.unit ? ` ${meta.unit}` : "")}
          onValueChange={([v]) => setAdjustment(v)}
          onValueCommit={([v]) => commit(v)}
          trackClassName={trackGradient ? "bg-transparent" : undefined}
        />
      </div>
    </SliderField>
  )
})
