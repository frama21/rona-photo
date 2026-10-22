import * as React from "react"
import { cn } from "@/shared/helpers/cn.helper"
import { fractionToValue, valueForKey, valueToFraction } from "@/shared/helpers/slider-model.helper"
import { useSliderGesture } from "@/shared/hooks/use-slider-gesture.hook"
import type { SliderProps } from "./types/slider.types"
import { HANDLED_KEYS, TOUCH_SLOP, WHEEL_SETTLE_MS, WHEEL_STEP_PX } from "./constants/slider.constant"

/**
 * LUMEN's own slider (SRS-CTL-001…009): live/commit events from one interaction model, Escape cancels a drag or key
 * edit, pointer capture keeps a drag alive outside the control, and the hit area is ≥ 24 px (32 px on touch).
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
      origin,
      fill = true,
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
    const originFraction = origin === undefined ? 0 : valueToFraction(Math.min(max, Math.max(min, origin)), range)
    const fillStart = Math.min(originFraction, fraction)
    const fillEnd = Math.max(originFraction, fraction)
    const showTick = origin !== undefined && origin > min && origin < max
    // Position changes animate (reset, keys, typed values) except under a finger or mouse, which must track 1:1.
    const [dragging, setDragging] = React.useState(false)

    /**
     * Slider value under a pointer position.
     * @param clientX - The pointer's x in client coordinates.
     * @returns The snapped value, or null when the track has no size.
     */
    const valueAt = (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect()
      if (!rect || rect.width <= 0) return null
      const rel = touchDrag.current
      // Touch drags move relative to where the finger started, so the thumb never jumps under the finger.
      if (rel) return fractionToValue(rel.f0 + (clientX - rel.x0) / rect.width, range)
      return fractionToValue((clientX - rect.left) / rect.width, range)
    }
    const touchDrag = React.useRef<{ x0: number; f0: number } | null>(null)

    // A touch may be the start of a vertical scroll through the panel, so it only becomes a drag once it moves
    // sideways; a still tap jumps on release. Starting at pointerdown made every swipe over a slider edit it.
    const touchStart = React.useRef<{ id: number; x: number; y: number } | null>(null)

    /**
     * Starts a drag: captures the pointer, focuses the slider and jumps to the pointer's value.
     * @param e - The pointer event.
     * @param from - Where a touch began; touch drags move relative to it.
     */
    const startDrag = (e: React.PointerEvent<HTMLDivElement>, from?: { x: number }) => {
      if (from) touchDrag.current = { x0: from.x, f0: fraction }
      const v = valueAt(e.clientX)
      if (v === null) return
      e.currentTarget.setPointerCapture?.(e.pointerId)
      e.currentTarget.focus()
      setDragging(true)
      gesture.dispatch({ type: "drag-start", value: v })
    }
    /**
     * Mouse and pen drag at once; touch waits to see whether the finger moves sideways (drag) or vertically (scroll).
     * @param e - The pointer event.
     */
    const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || e.button !== 0) return
      if (e.pointerType === "touch") touchStart.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      else startDrag(e)
    }
    /**
     * Turns a sideways touch into a drag, and moves the value while dragging.
     * @param e - The pointer event.
     * @returns Nothing.
     */
    const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const t = touchStart.current
      if (t?.id === e.pointerId) {
        const dx = Math.abs(e.clientX - t.x)
        if (dx < TOUCH_SLOP || dx < Math.abs(e.clientY - t.y)) return
        touchStart.current = null
        // Anchor at the point the drag was recognised, so the slop distance isn't applied as a jump.
        startDrag(e, { x: e.clientX })
        return
      }
      if (gesture.gesture() !== "drag") return
      // A missed pointerup (released over another window, capture lost) must not leave the thumb glued to the cursor.
      if (e.pointerType !== "touch" && e.buttons === 0) return endDrag()
      const v = valueAt(e.clientX)
      if (v !== null) gesture.dispatch({ type: "drag-move", value: v })
    }
    /**
     * A still tap jumps to the tapped value; otherwise ends the drag.
     * @param e - The pointer event.
     */
    const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (touchStart.current?.id === e.pointerId) {
        touchStart.current = null
        const v = valueAt(e.clientX)
        if (v === null) return
        e.currentTarget.focus()
        gesture.dispatch({ type: "drag-start", value: v })
        gesture.dispatch({ type: "drag-end" })
        return
      }
      endDrag()
    }
    /** Ends a drag (also when the browser takes the touch for scrolling). */
    const endDrag = () => {
      touchStart.current = null // the browser took the touch for scrolling
      touchDrag.current = null
      setDragging(false)
      gesture.dispatch({ type: "drag-end" })
    }

    // Native listeners: React's wheel/touchmove are passive, so they cannot stop the panel from scrolling.
    const live = React.useRef({ shown, disabled, gesture })
    live.current = { shown, disabled, gesture }
    React.useEffect(() => {
      const el = trackRef.current?.parentElement
      if (!el) return
      let acc = 0
      let settle = 0
      /**
       * A focused slider (clicked or tabbed to) takes the wheel; an unfocused one lets the panel scroll past it.
       * @param e - The wheel event.
       */
      const onWheel = (e: WheelEvent) => {
        if (live.current.disabled || document.activeElement !== el) return
        e.preventDefault()
        const px = e.deltaMode === 0 ? e.deltaY || e.deltaX : (e.deltaY || e.deltaX) * WHEEL_STEP_PX
        acc += px
        const steps = Math.trunc(acc / WHEEL_STEP_PX)
        if (!steps) return
        acc -= steps * WHEEL_STEP_PX
        const step = (e.shiftKey ? range.step * 10 : range.step) * -steps // wheel up / swipe left = increase
        const next = Math.min(max, Math.max(min, live.current.shown + step))
        live.current.gesture.dispatch({ type: "change", value: next })
        clearTimeout(settle)
        settle = window.setTimeout(() => live.current.gesture.dispatch({ type: "settle" }), WHEEL_SETTLE_MS)
      }
      /**
       * Once a touch is a slider drag, the panel must not scroll too: under touch-pan-y the browser would otherwise
       * take the vertical wobble of the finger, scroll, and cancel the drag mid-gesture.
       * @param e - The touch event.
       */
      const onTouchMove = (e: TouchEvent) => {
        if (live.current.gesture.gesture() === "drag") e.preventDefault()
      }
      el.addEventListener("wheel", onWheel, { passive: false })
      el.addEventListener("touchmove", onTouchMove, { passive: false })
      return () => {
        clearTimeout(settle)
        el.removeEventListener("wheel", onWheel)
        el.removeEventListener("touchmove", onTouchMove)
      }
    }, [min, max, range.step])

    /**
     * Arrow, Page and Home/End keys change the value; Escape cancels an active gesture.
     * @param e - The keyboard event.
     * @returns Nothing.
     */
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
    /**
     * Releasing a slider key commits the value.
     * @param e - The keyboard event.
     */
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
          "group relative flex h-6 w-full touch-pan-y px-3 pointer-coarse:px-3.5 select-none items-center focus-visible:shadow-none pointer-coarse:h-8 data-disabled:pointer-events-none data-disabled:opacity-50",
          className
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={endDrag}
        onLostPointerCapture={e => {
          // Touch pointers are implicitly captured by the touched child (thumb/track); taking capture onto the root
          // makes that child fire lostpointercapture, which bubbles here and used to end every touch drag at once.
          if (e.target === e.currentTarget && gesture.gesture() === "drag") endDrag()
        }}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={() => gesture.dispatch({ type: "settle" })}
      >
        {/* Lightroom-style (UIUX §4.2): hairline track, thicker accent fill from the neutral point, white thumb. */}
        <div ref={trackRef} className={cn("relative h-0.5 w-full rounded-full bg-border-strong", trackClassName)}>
          {showTick ? (
            <div
              aria-hidden="true"
              className="absolute top-1/2 h-2 w-px -translate-x-1/2 -translate-y-1/2 bg-muted-foreground/70"
              style={{ left: `${originFraction * 100}%` }}
            />
          ) : null}
          {fill ? (
            <div
              aria-hidden="true"
              className={cn(
                "absolute top-1/2 h-0.75 -translate-y-1/2 rounded-full bg-accent",
                !dragging && "transition-[left,width] duration-(--dur-base) ease-out"
              )}
              style={{ left: `${fillStart * 100}%`, width: `${(fillEnd - fillStart) * 100}%` }}
            />
          ) : null}
          <div
            aria-hidden="true"
            data-slider-thumb=""
            className={cn(
              "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.12),0_1px_3px_rgb(0_0_0/0.45)] pointer-coarse:size-5",
              "transition-[scale] duration-(--dur-base) ease-out group-active:scale-115",
              !dragging && "transition-[left,scale]",
              "group-focus-visible:shadow-[0_0_0_2px_var(--focus-inner),0_0_0_4px_var(--focus-outer)]"
            )}
            style={{ left: `${fraction * 100}%` }}
          />
        </div>
      </div>
    )
  }
)
Slider.displayName = "Slider"

export { Slider }
