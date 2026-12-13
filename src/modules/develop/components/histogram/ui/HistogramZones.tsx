/**
 * The histogram's five tonal drag zones as keyboard-operable sliders (SRS-CTL-010): Blacks, Shadows, Exposure ·
 * Highlights, Whites, each adjusting the same Light-panel value the pointer drag does, through the shared slider
 * model — so arrows/Shift/Page/Home/End behave like the panel sliders, Escape cancels, and one keypress run makes one
 * history entry. The zones are transparent and let pointer events through to the drag layer below.
 */

import { labelOf } from "../../../helpers/labels.helper"
import { announce } from "@/shared/components/a11y"
import { formatSigned } from "@/shared/helpers/format.helper"
import { valueForKey } from "@/shared/helpers/slider-model.helper"
import { useSliderGesture } from "@/shared/hooks/use-slider-gesture.hook"
import { LIGHT_PARAMS } from "@/shared/entities/edit-settings"
import { useLocale, useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { ZONES, KEYS } from "@/modules/develop/components/histogram/constants/histogram-zones.constant"

function Zone({ path, label }: Readonly<{ path: (typeof ZONES)[number]["path"]; label: string }>) {
  const t = useT()
  const locale = useLocale()
  const meta = LIGHT_PARAMS[path]
  const unitSuffix = meta.unit ? ` ${meta.unit}` : ""
  const value = useEditorStore(s => s.editSettings[path])
  const range = { min: meta.min, max: meta.max, step: meta.step }
  const gesture = useSliderGesture(value, range, {
    onLive: v => useEditorStore.getState().setAdjustment(path, v),
    onCommit: v => {
      useEditorStore.getState().commitHistory(label)
      announce(`${labelOf(t, label)} ${formatSigned(v, meta.decimals, locale)}${unitSuffix}`)
    }
  })
  const shown = gesture.value
  const text = `${formatSigned(shown, meta.decimals, locale)}${unitSuffix}`

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t("develop.histogram-zones.zone", { zone: labelOf(t, label) })}
      aria-valuemin={meta.min}
      aria-valuemax={meta.max}
      aria-valuenow={shown}
      aria-valuetext={text}
      className="group/zone pointer-events-none relative flex min-w-0 flex-1 basis-0 items-end justify-center outline-none focus-inset focus-visible:bg-foreground/10 first:justify-start last:justify-end"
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
      <span className="mx-1 mb-1 hidden whitespace-nowrap rounded-sm bg-toolbar/90 px-1 text-xs leading-none text-foreground group-focus-visible/zone:inline">
        {labelOf(t, label)}
      </span>
    </div>
  )
}

export function HistogramZones() {
  const t = useT()

  return (
    <fieldset
      aria-label={t("develop.histogram-zones.tonal-zones")}
      className="min-w-0 pointer-events-none absolute inset-0 flex"
    >
      {ZONES.map(z => (
        <Zone key={z.path} path={z.path} label={z.label} />
      ))}
    </fieldset>
  )
}
