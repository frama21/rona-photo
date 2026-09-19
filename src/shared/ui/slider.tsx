import * as React from "react"

import { cn } from "../lib/cn"
import { fractionToValue, valueForKey, valueToFraction } from "../lib/slider-model"
import { useSliderGesture } from "../lib/use-slider-gesture"

export interface SliderProps {
  /** One-element array, the v1.x shape. */
  value?: number[]
  defaultValue?: number[]
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  className?: string
  /** Extra classes for the track (e.g. `bg-transparent` when a gradient is painted behind it). */
  trackClassName?: string
  id?: string
  "aria-label"?: string
  "aria-labelledby"?: string
  /** Human text for assistive tech, e.g. "+0.5 EV" (SRS-CTL-007). Defaults to the number. */
  valueText?: (value: number) => string
  /** Live values while dragging or stepping (coalesced to one per frame). */
  onValueChange?: (value: number[]) => void
  /** Exactly one call per gesture that changed the value, with the last live value. */
  onValueCommit?: (value: number[]) => void
  /** true when a gesture starts, false when it ends or is cancelled. */
  onScrubChange?: (scrubbing: boolean) => void
}

const HANDLED_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End"
])

/**
 * LUMEN's own slider (SRS-CTL-001…009): live/commit events from one interaction model, Escape cancels a drag or key
 * edit, pointer capture keeps a drag alive outside the control, and the hit area is ≥ 24 px (44 px on touch).
 * Custom because Base UI's slider cannot cancel a drag and has no live/commit split.
 */
const Slider = React.forwardRef<HTMLDivElement, SliderProps>(
  (
    {
      value,
      defaultValue,
      min = 0,
      max = 100,
      step = 1,
      disabled,
      className,
      trackClassName,
      valueText,
      onValueChange,
      onValueCommit,
      onScrubChange,
      ...aria
    },
    ref
  ) => {
    const range = { min, max, step }
    const [uncontrolled, setUncontrolled] = React.useState(defaultValue?.[0] ?? min)
    const current = value !== undefined ? value[0] : uncontrolled
    const trackRef = React.useRef<HTMLDivElement>(null)

    const gesture = useSliderGesture(current, range, {
      onLive: v => {
        if (value === undefined) setUncontrolled(v)
        onValueChange?.([v])
      },
      onCommit: v => onValueCommit?.([v]),
      onScrub: onScrubChange
    })
    const shown = gesture.value
    const fraction = valueToFraction(shown, range)

    const valueAt = (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect()
      if (!rect || rect.width <= 0) return null
      return fractionToValue((clientX - rect.left) / rect.width, range)
    }

    const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || e.button !== 0) return
      const v = valueAt(e.clientX)
      if (v === null) return
      e.currentTarget.setPointerCapture?.(e.pointerId)
      e.currentTarget.focus()
      gesture.dispatch({ type: "drag-start", value: v })
    }
    const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (gesture.gesture() !== "drag") return
      const v = valueAt(e.clientX)
      if (v !== null) gesture.dispatch({ type: "drag-move", value: v })
    }
    const endDrag = () => gesture.dispatch({ type: "drag-end" })

    const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return
      if (e.key === "Escape") {
        if (gesture.gesture() === "idle") return // let dialogs and menus handle it
        e.preventDefault()
        e.stopPropagation()
        gesture.dispatch({ type: "cancel" })
        return
      }
      if (e.key === "Enter") return gesture.dispatch({ type: "settle" })
      if (!HANDLED_KEYS.has(e.key)) return
      const next = valueForKey(e.key, e.shiftKey, shown, range)
      e.preventDefault()
      if (next !== null) gesture.dispatch({ type: "change", value: next })
    }
    const onKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (HANDLED_KEYS.has(e.key)) gesture.dispatch({ type: "settle" })
    }

    return (
      <div
        ref={ref}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-orientation="horizontal"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={shown}
        aria-valuetext={valueText ? valueText(shown) : String(shown)}
        aria-disabled={disabled || undefined}
        {...aria}
        data-disabled={disabled ? "" : undefined}
        className={cn(
          "group relative flex h-6 w-full touch-none select-none items-center focus-visible:shadow-none pointer-coarse:h-11 data-disabled:pointer-events-none data-disabled:opacity-50",
          className
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={() => gesture.dispatch({ type: "settle" })}
      >
        <div
          ref={trackRef}
          className={cn("relative h-1.5 w-full rounded-full bg-border-strong/40", trackClassName)}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-accent"
            style={{ width: `${fraction * 100}%` }}
          />
          <div
            aria-hidden="true"
            className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-surface-raised group-focus-visible:shadow-[0_0_0_2px_var(--focus-inner),0_0_0_4px_var(--focus-outer)]"
            style={{ left: `${fraction * 100}%` }}
          />
        </div>
      </div>
    )
  }
)
Slider.displayName = "Slider"

export { Slider }
