import { useCallback, useRef } from "react"
import { Slider } from "@shared/ui"
import { clamp } from "@shared/lib/math"
import { cn } from "@shared/lib/cn"

export interface ColorWheelValue {
  hue: number // 0..360
  sat: number // 0..100
  lum: number // -100..100
}

export interface ColorWheelProps {
  value: ColorWheelValue
  onChange: (v: ColorWheelValue) => void
  onCommit: () => void
  label: string
  className?: string
}

const WHEEL_HUE_GRADIENT =
  "conic-gradient(from 0deg, hsl(0 90% 55%), hsl(60 90% 55%), hsl(120 90% 45%), hsl(180 90% 50%), hsl(240 90% 60%), hsl(300 90% 55%), hsl(0 90% 55%))"
const WHEEL_SAT_GRADIENT = "radial-gradient(circle, hsl(0 0% 100%) 0%, hsl(0 0% 100% / 0) 72%)"

/**
 * 96px hue/saturation wheel + luminance slider for color grading.
 * Angle convention matches conic-gradient: 0° at top, clockwise.
 */
export function ColorWheel(props: ColorWheelProps): React.JSX.Element {
  const { value, onChange, onCommit, label, className } = props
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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    draggingRef.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    onChange({ ...value, ...pointToHueSat(e.clientX, e.clientY) })
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!draggingRef.current) return
    onChange({ ...value, ...pointToHueSat(e.clientX, e.clientY) })
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!draggingRef.current) return
    draggingRef.current = false
    e.currentTarget.releasePointerCapture(e.pointerId)
    onCommit()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    let { hue, sat } = value
    switch (e.key) {
      case "ArrowLeft":
        hue = (hue + 355) % 360
        break
      case "ArrowRight":
        hue = (hue + 5) % 360
        break
      case "ArrowUp":
        sat = clamp(sat + 5, 0, 100)
        break
      case "ArrowDown":
        sat = clamp(sat - 5, 0, 100)
        break
      default:
        return
    }
    e.preventDefault()
    onChange({ ...value, hue, sat })
    onCommit()
  }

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
      <span className="text-xs text-muted-foreground">{label}</span>
      <div
        ref={wheelRef}
        role="slider"
        tabIndex={0}
        aria-label={`${label} hue and saturation`}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={value.hue}
        aria-valuetext={`Hue ${value.hue} degrees, saturation ${value.sat}`}
        className="relative h-24 w-24 shrink-0 cursor-crosshair touch-none rounded-full border border-panel-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ background: `${WHEEL_SAT_GRADIENT}, ${WHEEL_HUE_GRADIENT}` }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleReset}
        onKeyDown={handleKeyDown}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-background shadow"
          style={{ left: `${dotX}%`, top: `${dotY}%` }}
        />
      </div>
      <div className="flex w-full items-center gap-1.5">
        <Slider
          aria-label={`${label} luminance`}
          min={-100}
          max={100}
          step={1}
          value={[value.lum]}
          onValueChange={([v]) => onChange({ ...value, lum: v })}
          onValueCommit={([v]) => {
            // Re-apply before committing (keyboard commit can precede change)
            onChange({ ...value, lum: v })
            onCommit()
          }}
          className="py-1"
        />
        <span className="w-8 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">{value.lum}</span>
      </div>
      <span className="text-[10px] tabular-nums text-muted-foreground/70">
        H {Math.round(value.hue)}° · S {value.sat}
      </span>
    </div>
  )
}
