import * as React from "react"

import { cn } from "@/shared/helpers/cn.helper"
import { valueForKey } from "@/shared/helpers/slider-model.helper"
import { useSliderGesture } from "@/shared/hooks/use-slider-gesture.hook"
import { useLocale } from "@/shared/i18n"
import { formatNumber } from "@/shared/helpers/format-intl.helper"

export interface NumberFieldProps {
  value: number
  min: number
  max: number
  step: number
  decimals?: number
  disabled?: boolean
  className?: string
  id?: string
  "aria-label"?: string
  onValueChange?: (value: number) => void
  /** Once per edit that changed the value: on Enter or blur. */
  onValueCommit?: (value: number) => void
  onScrubChange?: (scrubbing: boolean) => void
}

/**
 * A numeric input that mirrors a slider (SRS-CTL-004): typing emits live values (clamped, non-finite ignored), Enter or
 * blur commits once, Escape reverts, and ↑/↓ step (Shift ×10) like the slider.
 */
const NumberField = React.forwardRef<HTMLInputElement, NumberFieldProps>(
  (
    {
      value,
      min,
      max,
      step,
      decimals = 0,
      disabled,
      className,
      onValueChange,
      onValueCommit,
      onScrubChange,
      ...aria
    },
    ref
  ) => {
    const range = { min, max, step }
    const gesture = useSliderGesture(value, range, {
      onLive: onValueChange,
      onCommit: onValueCommit,
      onScrub: onScrubChange
    })
    const [text, setText] = React.useState<string | null>(null) // non-null while the user is editing
    const locale = useLocale()
    // The field is edited as plain text, so the separator is the locale's; parsing accepts both `.` and `,`.
    /**
     * Formats a value for the field (locale digits, no grouping).
     * @param v - The value.
     * @returns The display text.
     */
    const fmt = (v: number) => formatNumber(v, locale, decimals, false)
    const shown = text ?? fmt(gesture.value)

    /**
     * Ends editing: settles or cancels the typed value and shows the formatted one again.
     * @param type - Whether to keep (`settle`) or discard (`cancel`) the edit.
     */
    const finish = (type: "settle" | "cancel") => {
      gesture.dispatch({ type })
      setText(null)
    }

    return (
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        value={shown}
        {...aria}
        className={cn(
          "h-6 w-14 pointer-coarse:h-9 pointer-coarse:text-sm rounded-sm border border-transparent bg-transparent px-1 text-right text-xs tabular-nums hover:border-border focus-visible:border-border-strong focus-visible:outline-none disabled:opacity-50",
          className
        )}
        onFocus={e => {
          setText(fmt(gesture.value))
          e.currentTarget.select()
        }}
        onChange={e => {
          setText(e.target.value)
          const parsed = Number(e.target.value.trim().replace(",", "."))
          if (e.target.value.trim() !== "" && Number.isFinite(parsed))
            gesture.dispatch({ type: "change", value: parsed })
        }}
        onKeyDown={e => {
          if (e.key === "Enter") {
            e.preventDefault()
            finish("settle")
          } else if (e.key === "Escape" && (text !== null || gesture.gesture() !== "idle")) {
            e.preventDefault()
            e.stopPropagation()
            finish("cancel")
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault()
            const next = valueForKey(e.key, e.shiftKey, gesture.value, range)
            if (next !== null) {
              gesture.dispatch({ type: "change", value: next })
              setText(fmt(next))
            }
          }
        }}
        onKeyUp={e => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") gesture.dispatch({ type: "settle" })
        }}
        onBlur={() => finish("settle")}
      />
    )
  }
)
NumberField.displayName = "NumberField"

export { NumberField }
