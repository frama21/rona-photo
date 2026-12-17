import { useRef } from "react"
import { SPLIT_MIN_GAP, type ToneCurve } from "@/core/entities/edit-settings"
import { GESTURE_CONFIG } from "@/shared/constants"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { labelOf } from "../../../../helpers"
import { useEditorStore } from "../../../../stores"
import { useInteractionScrub } from "../../../../hooks"
import { PARAMETRIC_SPLITS } from "../../constants/tone-curve.constants"

/**
 * The parametric curve's region edges (DS GraphEditor `cs-tone-split`): one track as wide as the graph with three
 * handles that never come closer than 5 % to each other. Pressing the track moves the nearest handle there and drags
 * it; each handle is a slider for the keyboard. A double click or double tap on a handle puts it back at its default
 * (DS GraphEditor, as Slider). One gesture or key press is one undo step.
 */
export function SplitTrack(
  props: Readonly<{ curve: ToneCurve; onPhoto?: boolean; size?: number }>
): React.JSX.Element {
  const { curve, onPhoto, size } = props
  const t = useT()
  const trackRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ index: number; start: number } | null>(null)
  const scrub = useInteractionScrub()
  const keyStart = useRef<number | null>(null)
  const lastTap = useRef<{ index: number; time: number } | null>(null)
  const values = PARAMETRIC_SPLITS.map(s => curve[s.field])

  /**
   * The range a handle may take, inside its neighbours.
   * @param i - The handle.
   * @param v - The current edges.
   * @returns Lowest and highest value.
   */
  const bounds = (i: number, v: readonly number[]): [number, number] => [
    i === 0 ? SPLIT_MIN_GAP : v[i - 1] + SPLIT_MIN_GAP,
    i === v.length - 1 ? 100 - SPLIT_MIN_GAP : v[i + 1] - SPLIT_MIN_GAP
  ]
  /**
   * The edges as stored right now (a drag reads them between renders).
   * @returns The three edges.
   */
  const live = (): number[] =>
    PARAMETRIC_SPLITS.map(s => useEditorStore.getState().editSettings.toneCurve[s.field])
  /**
   * Moves one handle, kept inside its neighbours (live, no undo step yet).
   * @param i - The handle.
   * @param v - The wanted value, 0..100.
   */
  const set = (i: number, v: number): void => {
    const [lo, hi] = bounds(i, live())
    useEditorStore
      .getState()
      .setAdjustment(`toneCurve.${PARAMETRIC_SPLITS[i].field}`, Math.min(hi, Math.max(lo, Math.round(v))))
  }
  /**
   * Takes one undo step when the handle moved.
   * @param i - The handle.
   * @param start - Its value before the gesture.
   */
  const commit = (i: number, start: number): void => {
    if (live()[i] !== start) useEditorStore.getState().commitHistory(`Curve ${PARAMETRIC_SPLITS[i].name}`)
  }
  /**
   * The track value under a pointer.
   * @param clientX - The pointer's x.
   * @returns 0..100 (unclamped).
   */
  const valueAt = (clientX: number): number => {
    const r = trackRef.current!.getBoundingClientRect()
    return ((clientX - r.left) / r.width) * 100
  }

  /**
   * Grabs the nearest handle and moves it under the pointer.
   * @param e - The pointer event.
   */
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    // A second press on the same handle within the double-tap delay resets it (mouse and touch alike).
    const hit = (e.target as HTMLElement).dataset.index
    const last = lastTap.current
    lastTap.current = hit === undefined ? null : { index: Number(hit), time: e.timeStamp }
    if (
      hit !== undefined &&
      last?.index === Number(hit) &&
      e.timeStamp - last.time < GESTURE_CONFIG.doubleTapDelay
    ) {
      const i = Number(hit)
      const start = live()[i]
      lastTap.current = null
      set(i, PARAMETRIC_SPLITS[i].defaultValue)
      commit(i, start)
      return
    }
    const v = valueAt(e.clientX)
    let index = 0
    values.forEach((s, i) => {
      if (Math.abs(s - v) < Math.abs(values[index] - v)) index = i
    })
    drag.current = { index, start: values[index] }
    scrub(true)
    e.currentTarget.setPointerCapture(e.pointerId)
    set(index, v)
    ;(trackRef.current?.querySelector(`[data-index="${index}"]`) as HTMLElement | null)?.focus({
      preventScroll: true
    })
  }
  /**
   * Drags the grabbed handle.
   * @param e - The pointer event.
   */
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (drag.current) set(drag.current.index, valueAt(e.clientX))
  }
  /** Ends the drag with one undo step. */
  const onPointerUp = (): void => {
    const d = drag.current
    drag.current = null
    scrub(false)
    if (d) commit(d.index, d.start)
  }
  /**
   * Arrows move the focused handle 1 (Shift 10), Home/End to its limits.
   * @param e - The key event.
   * @param i - The handle.
   */
  const onKeyDown = (e: React.KeyboardEvent, i: number): void => {
    const step = e.shiftKey ? 10 : 1
    const [lo, hi] = bounds(i, values)
    let next: number | null = null
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = values[i] + step
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = values[i] - step
    else if (e.key === "Home") next = lo
    else if (e.key === "End") next = hi
    if (next === null) return
    e.preventDefault()
    keyStart.current ??= values[i]
    set(i, next)
  }
  /**
   * Takes the undo step once the key is released (a held key repeats).
   * @param i - The handle.
   */
  const onKeyUp = (i: number): void => {
    if (keyStart.current !== null) commit(i, keyStart.current)
    keyStart.current = null
  }

  return (
    <div // NOSONAR: a positioned slider track; <fieldset> brings its own border/padding and breaks absolute children
      ref={trackRef}
      role="group"
      aria-label={t("develop.curve.splits")}
      className={cn(
        "relative mx-auto h-6 w-full touch-none select-none pointer-coarse:h-8",
        onPhoto ? "drop-shadow-[0_0_1px_var(--scrim)]" : "max-w-64 pointer-coarse:max-w-56"
      )}
      style={onPhoto && size ? { width: size } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={() => scrub(false)}
    >
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full",
          onPhoto ? "bg-white/60" : "bg-border-strong"
        )}
      />
      {values.map((v, i) => {
        const [lo, hi] = bounds(i, values)
        return (
          <div
            key={PARAMETRIC_SPLITS[i].field}
            data-index={i}
            role="slider"
            tabIndex={0}
            aria-label={labelOf(t, PARAMETRIC_SPLITS[i].name)}
            aria-orientation="horizontal"
            aria-valuemin={lo}
            aria-valuemax={hi}
            aria-valuenow={v}
            onKeyDown={e => onKeyDown(e, i)}
            onKeyUp={() => onKeyUp(i)}
            className={cn(
              "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full shadow-[0_0_0_2px_var(--bg)] outline-none pointer-coarse:size-5",
              "focus-visible:shadow-[0_0_0_2px_var(--focus-inner),0_0_0_4px_var(--focus-outer)]",
              onPhoto ? "bg-white" : "bg-fg"
            )}
            style={{ left: `${v}%` }}
          />
        )
      })}
    </div>
  )
}
