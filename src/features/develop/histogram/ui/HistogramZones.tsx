/**
 * The histogram's five tonal drag zones as keyboard-operable sliders (SRS-CTL-010): Blacks · Shadows · Exposure ·
 * Highlights · Whites, each adjusting the same Light-panel value the pointer drag does, through the shared slider
 * model — so arrows/Shift/Page/Home/End behave like the panel sliders, Escape cancels, and one keypress run makes one
 * history entry. The zones are transparent and let pointer events through to the drag layer below.
 */
import { labelOf } from "../../lib/labels"
import { useAppStore } from "@shared/store"
import { cn } from "@shared/lib/cn"
import { announce } from "@shared/a11y"
import { formatSigned } from "@shared/lib/format"
import { valueForKey } from "@shared/lib/slider-model"
import { useSliderGesture } from "@shared/lib/use-slider-gesture"
import { LIGHT_PARAMS } from "@engine/domain/edit-settings"
import { useLocale, useT } from "@shared/i18n"

export const ZONES = [
  { path: "blacks", label: "Blacks" },
  { path: "shadows", label: "Shadows" },
  { path: "exposure", label: "Exposure" },
  { path: "highlights", label: "Highlights" },
  { path: "whites", label: "Whites" }
] as const

const KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"])

function Zone({ path, label, index }: { path: (typeof ZONES)[number]["path"]; label: string; index: number }) {
  const t = useT()
  const locale = useLocale()
  const meta = LIGHT_PARAMS[path]
  const value = useAppStore(s => s.editor.editSettings[path])
  const range = { min: meta.min, max: meta.max, step: meta.step }
  const gesture = useSliderGesture(value, range, {
    onLive: v => useAppStore.getState().editor.setAdjustment(path, v),
    onCommit: v => {
      useAppStore.getState().editor.commitHistory(label)
      announce(`${labelOf(t, label)} ${formatSigned(v, meta.decimals, locale)}${meta.unit ? ` ${meta.unit}` : ""}`)
    }
  })
  const shown = gesture.value
  const text = `${formatSigned(shown, meta.decimals, locale)}${meta.unit ? ` ${meta.unit}` : ""}`

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t("develop.histogram-zones.zone", { zone: labelOf(t, label) })}
      aria-valuemin={meta.min}
      aria-valuemax={meta.max}
      aria-valuenow={shown}
      aria-valuetext={text}
      className={cn(
        "group/zone pointer-events-none relative flex flex-1 items-end justify-center outline-none focus-visible:shadow-none focus-visible:bg-foreground/10",
        index > 0 && "border-l border-foreground/15"
      )}
      onKeyDown={e => {
        if (e.key === "Escape") {
          if (gesture.gesture() === "idle") return
          e.preventDefault()
          e.stopPropagation()
          gesture.dispatch({ type: "cancel" })
          return
        }
        if (!KEYS.has(e.key)) return
        e.preventDefault()
        const next = valueForKey(e.key, e.shiftKey, shown, range)
        if (next !== null) gesture.dispatch({ type: "change", value: next })
      }}
      onKeyUp={e => KEYS.has(e.key) && gesture.dispatch({ type: "settle" })}
      onBlur={() => gesture.dispatch({ type: "settle" })}
    >
      <span className="mb-1 hidden rounded-sm bg-toolbar/90 px-1 text-xs leading-none text-foreground group-focus-visible/zone:inline">
        {labelOf(t, label)}
      </span>
    </div>
  )
}

export function HistogramZones() {
  const t = useT()

  return (
    <div
      role="group"
      aria-label={t("develop.histogram-zones.tonal-zones")}
      className="pointer-events-none absolute inset-0 flex"
    >
      {ZONES.map((z, i) => (
        <Zone key={z.path} path={z.path} label={z.label} index={i} />
      ))}
    </div>
  )
}
