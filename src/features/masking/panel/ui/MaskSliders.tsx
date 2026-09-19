import * as React from "react"
import { useAppStore } from "@shared/store"
import type { MaskAdjustments } from "@engine/domain/edit-settings"
import { Slider, Tooltip, TooltipContent, TooltipTrigger } from "@shared/ui"

export interface MaskParamMeta {
  key: keyof MaskAdjustments
  label: string
  min: number
  max: number
  step: number
  decimals: number
}

export const MASK_PARAMS: MaskParamMeta[] = [
  { key: "exposure", label: "Exposure", min: -5, max: 5, step: 0.01, decimals: 2 },
  { key: "contrast", label: "Contrast", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "highlights", label: "Highlights", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "shadows", label: "Shadows", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "whites", label: "Whites", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "blacks", label: "Blacks", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "temp", label: "Temp", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "tint", label: "Tint", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "saturation", label: "Saturation", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "clarity", label: "Clarity", min: -100, max: 100, step: 1, decimals: 0 }
]

/** Keys Radix's Slider treats as value-changing — used to bracket the
 *  overlay-suppress flag around a keyboard interaction (see SliderRow). */
export const SLIDER_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End"
])

/** Label that reveals a short explanation on hover — the dotted underline is
 *  the only hint it needs; no one has to be told to hover it first. */
export function HintLabel({ text, hint }: { text: string; hint?: string }): React.JSX.Element {
  if (!hint) return <span className="text-xs text-muted-foreground">{text}</span>
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="cursor-help text-xs text-muted-foreground underline decoration-dotted underline-offset-2">
            {text}
          </span>
        }
      />
      <TooltipContent side="left" className="max-w-56 text-xs">
        {hint}
      </TooltipContent>
    </Tooltip>
  )
}

export function SliderRow({
  label,
  hint,
  value,
  min,
  max,
  step,
  decimals,
  onChange,
  onCommit
}: {
  label: string
  hint?: string
  value: number
  min: number
  max: number
  step: number
  decimals: number
  onChange: (v: number) => void
  onCommit: (v: number) => void
}): React.JSX.Element {
  const setSuppressMaskOverlay = useAppStore(s => s.editor.setSuppressMaskOverlay)
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between">
        <HintLabel text={label} hint={hint} />
        <span className="text-xs tabular-nums text-foreground">{value.toFixed(decimals)}</span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        // The suppress toggle is bracketed by raw pointer/key lifecycle
        // events, not onValueChange/onValueCommit: for a *controlled*
        // Radix Slider, onValueCommit can fire before onValueChange in the
        // same tick (keyboard), or not fire at all if a drag ends back at
        // its starting value (mouse) — either way the "true" write would
        // stick and the overlay would never come back. Pointer/key down-up
        // pairs always fire regardless of whether the value changed.
        onPointerDown={() => setSuppressMaskOverlay(true)}
        onPointerUp={() => setSuppressMaskOverlay(false)}
        onKeyDown={e => {
          if (SLIDER_KEYS.has(e.key)) setSuppressMaskOverlay(true)
        }}
        onKeyUp={e => {
          if (SLIDER_KEYS.has(e.key)) setSuppressMaskOverlay(false)
        }}
        onValueChange={([v]) => onChange(v)}
        onValueCommit={([v]) => {
          // Re-apply before committing (keyboard commit can precede change)
          onChange(v)
          onCommit(v)
        }}
        aria-label={label}
      />
    </div>
  )
}

/**
 * Live tool-preference sliders (Size/Feather/Flow) for the brush — these
 * write to the shared `brushSettings`, not a per-mask value, so unlike
 * SliderRow they have nothing to commit to history. They also don't suppress
 * the mask overlay: they only shape the *next* stroke, so they can never
 * change what an already-painted stroke looks like — hiding the overlay
 * while adjusting them would blank out already-correct paint for no reason.
 */
export function BrushSlider({
  label,
  hint,
  value,
  min,
  max,
  onChange
}: {
  label: string
  hint: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between">
        <HintLabel text={label} hint={hint} />
        <span className="text-xs tabular-nums text-foreground">{Math.round(value)}</span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={1}
        onValueChange={([v]) => onChange(v)}
        aria-label={label}
      />
    </div>
  )
}
