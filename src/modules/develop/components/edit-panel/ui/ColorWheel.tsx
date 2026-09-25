import { useCallback, useRef } from "react"
import { NumberField, Slider } from "@/shared/components/ui"
import { clamp } from "@/core/helpers"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"

const FIELD_KEYS = {
  hue: "develop.color-wheel.field-hue",
  sat: "develop.color-wheel.field-sat",
  lum: "develop.color-wheel.field-lum"
} as const

export interface ColorWheelValue {
  hue: number // 0..360
  sat: number // 0..100
  lum: number // -100..100
}

interface ColorWheelProps {
  value: ColorWheelValue
  onChange: (v: ColorWheelValue) => void
  onCommit: () => void
  label: string
  className?: string
  /** Wheel diameter in px (default 96). */
  size?: number
  /**
   * Wheel only: no title, luminance slider or number fields. The mobile Grading view names the zone in its
   * header and shows Hue / Saturation / Luminance as full slider rows under the wheel instead.
   */
  bare?: boolean
}

const WHEEL_HUE_GRADIENT =
  "conic-gradient(from 0deg, hsl(0 90% 55%), hsl(60 90% 55%), hsl(120 90% 45%), hsl(180 90% 50%), hsl(240 90% 60%), hsl(300 90% 55%), hsl(0 90% 55%))"
const WHEEL_SAT_GRADIENT = "radial-gradient(circle, hsl(0 0% 100%) 0%, hsl(0 0% 100% / 0) 72%)"

/** The wheel's hue ring unrolled, for a Hue slider track (same stops, one source of truth). */
export const HUE_TRACK_GRADIENT = WHEEL_HUE_GRADIENT.replace(
  "conic-gradient(from 0deg,",
  "linear-gradient(to right,"
)

/**
 * 96px hue/saturation wheel + luminance slider for color grading.
 * Angle convention matches conic-gradient: 0° at top, clockwise.
 */
export function ColorWheel(props: ColorWheelProps): React.JSX.Element {
  const t = useT()

  const { value, onChange, onCommit, label, className, size, bare = false } = props
  const wheelRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const pointToHueSat = useCallback(
    (
      clientX: number,
      clientY: number
    ): {
      hue: number
      sat: number
    } => {
      const el = wheelRef.current
      if (!el) return { hue: 0, sat: 0 }
      const rect = el.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const dx = clientX - cx
      const dy = clientY - cy
      const radius = rect.width / 2
      const hue = (Math.atan2(dx, -dy) * (180 / Math.PI) + 360) % 360
      const sat = clamp(Math.round((Math.hypot(dx, dy) / radius) * 100), 0, 100)
      return { hue: Math.round(hue), sat }
    },
    []
  )

  /** Value before the current pointer drag or key run — what Escape restores, and how "unchanged" is detected. */
  const startRef = useRef<ColorWheelValue | null>(null)
  const latest = useRef(value)
  latest.current = value

  /** Ends a drag or key gesture, committing it when the value changed. */
  const finish = (): void => {
    const start = startRef.current
    startRef.current = null
    draggingRef.current = false
    // One history entry per gesture, and none when it ended where it began.
    if (start && (start.hue !== latest.current.hue || start.sat !== latest.current.sat)) onCommit()
  }

  /** Aborts the gesture and restores the value it started from. */
  const cancel = (): void => {
    const start = startRef.current
    if (!start) return
    startRef.current = null
    draggingRef.current = false
    onChange(start)
  }

  /**
   * Starts a drag and jumps to the pointer's hue and saturation.
   * @param e - The pointer event.
   */
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    draggingRef.current = true
    startRef.current = { ...value }
    e.currentTarget.setPointerCapture(e.pointerId)
    onChange({ ...value, ...pointToHueSat(e.clientX, e.clientY) })
  }

  /**
   * Follows the pointer while dragging.
   * @param e - The pointer event.
   */
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!draggingRef.current) return
    onChange({ ...value, ...pointToHueSat(e.clientX, e.clientY) })
  }

  /**
   * Ends the drag.
   * @param e - The pointer event.
   */
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!draggingRef.current) return
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    finish()
  }

  /**
   * Arrows move hue and saturation (Shift for bigger steps), Escape cancels.
   * @param e - The keyboard event.
   */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === "Escape") {
      if (!startRef.current) return // nothing in progress: let dialogs and menus have it
      e.preventDefault()
      e.stopPropagation()
      cancel()
      return
    }
    const step = e.shiftKey ? 10 : 1
    let { hue, sat } = value
    switch (e.key) {
      case "ArrowLeft":
        hue = (hue - step + 360) % 360
        break
      case "ArrowRight":
        hue = (hue + step) % 360
        break
      case "ArrowUp":
        sat = clamp(sat + step, 0, 100)
        break
      case "ArrowDown":
        sat = clamp(sat - step, 0, 100)
        break
      default:
        return
    }
    e.preventDefault()
    if (!draggingRef.current && !startRef.current) startRef.current = { ...value }
    onChange({ ...value, hue, sat })
  }

  /**
   * Releasing an arrow key commits the value.
   * @param e - The keyboard event.
   */
  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (!draggingRef.current && e.key.startsWith("Arrow")) finish()
  }

  /** Resets the wheel to neutral (one undo step). */
  const handleReset = (): void => {
    onChange({ hue: 0, sat: 0, lum: 0 })
    onCommit()
  }

  // Dot position: angle from top, clockwise; radius scaled by saturation
  const angleRad = (value.hue * Math.PI) / 180
  const r = value.sat / 100
  const dotX = 50 + Math.sin(angleRad) * r * 50
  const dotY = 50 - Math.cos(angleRad) * r * 50

  return (
    <div className={cn("flex flex-col items-center gap-1.5", className)}>
      {!bare && <span className="text-xs text-muted-foreground">{label}</span>}
      <div
        ref={wheelRef}
        role="slider"
        tabIndex={0}
        aria-label={t("develop.color-wheel.hue-saturation", { label })}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={value.hue}
        aria-valuetext={`Hue ${value.hue} degrees, saturation ${value.sat}`}
        className="relative h-24 w-24 shrink-0 cursor-crosshair touch-none rounded-full border border-panel-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{
          background: `${WHEEL_SAT_GRADIENT}, ${WHEEL_HUE_GRADIENT}`,
          ...(size ? { width: size, height: size } : null)
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleReset}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={finish}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-background shadow"
          style={{ left: `${dotX}%`, top: `${dotY}%` }}
        />
      </div>
      {!bare && (
        <>
          <div className="flex w-full items-center gap-1.5">
            <Slider
              aria-label={t("develop.color-wheel.luminance", { label })}
              min={-100}
              max={100}
              step={1}
              value={[value.lum]}
              origin={0}
              onValueChange={([v]) => onChange({ ...value, lum: v })}
              onValueCommit={() => onCommit()}
              className="py-1"
            />
          </div>
          {/* Numeric equivalents of the wheel and slider (SRS-CTL-004, WCAG 2.5.7). */}
          <div className="grid w-full grid-cols-3 gap-0.5 text-xs text-muted-foreground">
            {(
              [
                ["Hue", "hue", 0, 360],
                ["Sat", "sat", 0, 100],
                ["Lum", "lum", -100, 100]
              ] as const
            ).map(([short, key, min, max]) => (
              <label key={key} className="flex min-w-0 flex-col items-center">
                {short}
                <NumberField
                  aria-label={t("develop.color-wheel.field", { label, field: t(FIELD_KEYS[key]) })}
                  value={value[key]}
                  min={min}
                  max={max}
                  step={1}
                  className="w-full min-w-0 px-0 text-center"
                  onValueChange={v => onChange({ ...latest.current, [key]: v })}
                  onValueCommit={() => onCommit()}
                />
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
