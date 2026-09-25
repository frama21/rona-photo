import { memo, type ReactNode } from "react"
import type { ParamMeta } from "@/shared/entities/edit-settings"
import { NumberField, Slider, SliderField } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { formatSigned } from "@/shared/helpers/format.helper"
import { useLocale, useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

/**
 * Resolve a numeric value at a dot-path, e.g. "vignette.amount".
 * @param obj - The settings object.
 * @param path - Dot-separated path.
 * @returns The number, or 0 when missing.
 */
function getByPath(obj: unknown, path: string): number {
  let cur: unknown = obj
  for (const key of path.split(".")) {
    if (cur == null || typeof cur !== "object") return 0
    cur = (cur as Record<string, unknown>)[key]
  }
  return typeof cur === "number" ? cur : 0
}

interface AdjustmentSliderProps {
  label: string
  path: string
  meta: ParamMeta
  /** Label used in history entries when it should differ from the row label. */
  historyLabel?: string
  /** Optional gradient painted behind the track (e.g. temp/tint). */
  trackGradient?: string
  /** Optional marker before the label (e.g. the HSL colour swatch). */
  leading?: ReactNode
}

export const AdjustmentSlider = memo(function AdjustmentSlider(props: AdjustmentSliderProps): React.JSX.Element {
  const t = useT()
  const locale = useLocale()

  const { label, path, meta, historyLabel, trackGradient, leading } = props
  const value = useEditorStore(s => getByPath(s.editSettings, path))
  const modified = value !== meta.defaultValue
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
    useEditorStore.getState().commitHistory(`${commitLabel} ${formatSigned(v, meta.decimals)}`)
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
      resetLabel={t("develop.adjustment-slider.reset", { label })}
      value={
        <NumberField
          aria-label={t("develop.adjustment-slider.value", { label })}
          value={value}
          min={meta.min}
          max={meta.max}
          step={meta.step}
          decimals={meta.decimals}
          className={cn(
            "transition-colors duration-(--dur-base)",
            modified ? "font-medium text-foreground" : "text-muted-foreground"
          )}
          onValueChange={setAdjustment}
          onValueCommit={commit}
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
          valueText={v => `${formatSigned(v, meta.decimals, locale)}${meta.unit ? ` ${meta.unit}` : ""}`}
          onValueChange={([v]) => setAdjustment(v)}
          onValueCommit={([v]) => commit(v)}
          trackClassName={trackGradient ? "bg-transparent" : undefined}
        />
      </div>
    </SliderField>
  )
})
