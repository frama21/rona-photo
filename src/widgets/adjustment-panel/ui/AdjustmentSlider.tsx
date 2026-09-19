import { memo } from "react"
import { X } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ParamMeta } from "@engine/domain/edit-settings"
import { Slider } from "@shared/ui"
import { cn } from "@shared/lib/cn"
import { formatSigned } from "@shared/lib/format"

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
  const { label, path, meta, compact, historyLabel, trackGradient } = props
  const value = useAppStore(s => getByPath(s.editor.editSettings, path))
  const modified = value !== meta.defaultValue
  const commitLabel = historyLabel ?? label

  const setAdjustment = (v: number): void => {
    useAppStore.getState().editor.setAdjustment(path, v)
  }

  const reset = (): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment(path, meta.defaultValue)
    editor.commitHistory(`Reset ${commitLabel}`)
  }

  return (
    <div className={cn("group flex items-center gap-2", compact ? "py-2" : "py-1")} onDoubleClick={reset}>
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
          onValueChange={([v]) => setAdjustment(v)}
          onValueCommit={([v]) => {
            // Re-apply before committing: with keyboard input Radix can fire
            // commit before the change reaches the store, which would snapshot
            // a stale value into history.
            setAdjustment(v)
            useAppStore.getState().editor.commitHistory(`${commitLabel} ${formatSigned(v, meta.decimals)}`)
          }}
          className={cn("py-1.5", trackGradient && "**:data-orientation:bg-transparent")}
        />
      </div>
      <span
        className={cn(
          "w-11 shrink-0 text-right text-xs tabular-nums",
          modified ? "font-medium text-foreground" : "text-muted-foreground"
        )}
      >
        {value.toFixed(meta.decimals)}
      </span>
      <button
        type="button"
        aria-label={`Reset ${label}`}
        title={`Reset ${label}`}
        onClick={reset}
        className={cn(
          "shrink-0 rounded-sm p-0.5 text-muted-foreground transition-opacity hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          modified
            ? "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            : "pointer-events-none opacity-0"
        )}
        tabIndex={modified ? 0 : -1}
      >
        <X className="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  )
})
