import { memo } from "react"
import { RotateCcw } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ParamMeta } from "@engine/domain/edit-settings"
import { NumberField, Slider } from "@shared/ui"
import { cn } from "@shared/lib/cn"
import { formatSigned } from "@shared/lib/format"
import { useLocale, useT } from "@shared/i18n"

/** Resolve a numeric value at a dot-path, e.g. "vignette.amount". */
function getByPath(obj: unknown, path: string): number {
  let cur: unknown = obj
  for (const key of path.split(".")) {
    if (cur == null || typeof cur !== "object") return 0
    cur = (cur as Record<string, unknown>)[key]
  }
  return typeof cur === "number" ? cur : 0
}

export interface AdjustmentSliderProps {
  label: string
  path: string
  meta: ParamMeta
  compact?: boolean
  /** Label used in history entries when it should differ from the row label. */
  historyLabel?: string
  /** Optional gradient painted behind the track (e.g. temp/tint). */
  trackGradient?: string
}

export const AdjustmentSlider = memo(function AdjustmentSlider(props: AdjustmentSliderProps): React.JSX.Element {
  const t = useT()
  const locale = useLocale()

  const { label, path, meta, compact, historyLabel, trackGradient } = props
  const value = useAppStore(s => getByPath(s.editor.editSettings, path))
  const modified = value !== meta.defaultValue
  const commitLabel = historyLabel ?? label

  const setAdjustment = (v: number): void => {
    useAppStore.getState().editor.setAdjustment(path, v)
  }

  const commit = (v: number): void => {
    useAppStore.getState().editor.commitHistory(`${commitLabel} ${formatSigned(v, meta.decimals)}`)
  }

  const reset = (): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment(path, meta.defaultValue)
    editor.commitHistory(`Reset ${commitLabel}`)
  }

  return (
    <div className={cn("group flex items-center gap-2", compact ? "py-1.5" : "py-0.5")} onDoubleClick={reset}>
      <span
        className={cn("shrink-0 truncate text-xs text-muted-foreground", compact ? "w-16" : "w-18")}
        title={label}
      >
        {label}
      </span>
      <div className="relative min-w-0 flex-1">
        {trackGradient ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full opacity-60"
            style={{ background: trackGradient }}
          />
        ) : null}
        <Slider
          aria-label={label}
          min={meta.min}
          max={meta.max}
          step={meta.step}
          value={[value]}
          valueText={v => `${formatSigned(v, meta.decimals, locale)}${meta.unit ? ` ${meta.unit}` : ""}`}
          onValueChange={([v]) => setAdjustment(v)}
          onValueCommit={([v]) => commit(v)}
          trackClassName={trackGradient ? "bg-transparent" : undefined}
        />
      </div>
      <NumberField
        aria-label={t("develop.adjustment-slider.value", { label })}
        value={value}
        min={meta.min}
        max={meta.max}
        step={meta.step}
        decimals={meta.decimals}
        className={modified ? "font-medium text-foreground" : "text-muted-foreground"}
        onValueChange={setAdjustment}
        onValueCommit={commit}
      />
      <button
        type="button"
        aria-label={t("develop.adjustment-slider.reset", { label })}
        title={t("develop.adjustment-slider.reset", { label })}
        onClick={reset}
        disabled={!modified}
        className="shrink-0 rounded-sm p-1 text-muted-foreground transition-colors duration-(--dur-base) hover:text-foreground focus-visible:outline-none disabled:opacity-30"
      >
        <RotateCcw className="size-3" aria-hidden="true" />
      </button>
    </div>
  )
})
