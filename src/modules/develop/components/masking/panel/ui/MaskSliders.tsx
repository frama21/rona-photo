import * as React from "react"
import type { MaskAdjustments } from "@/shared/entities/edit-settings"
import { NumberField, Slider, SliderField, Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui"
import { useT, type MessageKey } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"

interface MaskParamMeta {
  key: keyof MaskAdjustments
  /** English name recorded in history entries (stored project data). */
  name: string
  labelKey: MessageKey
  min: number
  max: number
  step: number
  decimals: number
}

export const MASK_PARAMS: MaskParamMeta[] = [
  {
    key: "exposure",
    name: "Exposure",
    labelKey: "develop.label.exposure",
    min: -5,
    max: 5,
    step: 0.01,
    decimals: 2
  },
  {
    key: "contrast",
    name: "Contrast",
    labelKey: "develop.label.contrast",
    min: -100,
    max: 100,
    step: 1,
    decimals: 0
  },
  {
    key: "highlights",
    name: "Highlights",
    labelKey: "develop.label.highlights",
    min: -100,
    max: 100,
    step: 1,
    decimals: 0
  },
  {
    key: "shadows",
    name: "Shadows",
    labelKey: "develop.label.shadows",
    min: -100,
    max: 100,
    step: 1,
    decimals: 0
  },
  { key: "whites", name: "Whites", labelKey: "develop.label.whites", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "blacks", name: "Blacks", labelKey: "develop.label.blacks", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "temp", name: "Temp", labelKey: "common.temp", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "tint", name: "Tint", labelKey: "common.tint", min: -100, max: 100, step: 1, decimals: 0 },
  {
    key: "saturation",
    name: "Saturation",
    labelKey: "common.saturation",
    min: -100,
    max: 100,
    step: 1,
    decimals: 0
  },
  { key: "clarity", name: "Clarity", labelKey: "develop.label.clarity", min: -100, max: 100, step: 1, decimals: 0 }
]

/**
 * Label that reveals a short explanation on hover — the dotted underline is
 * the only hint it needs; no one has to be told to hover it first.
 */
function HintLabel({ text, hint }: { text: string; hint?: string }): React.JSX.Element {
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
  defaultValue,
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
  /** Neutral value: the fill grows from it and a reset button appears once the value leaves it. */
  defaultValue?: number
  onChange: (v: number) => void
  onCommit: (v: number) => void
}): React.JSX.Element {
  const setSuppressMaskOverlay = useEditorStore(s => s.setSuppressMaskOverlay)
  const t = useT()
  /**
   * Sets and commits a typed value in one go.
   * @param v - The value.
   */
  const commit = (v: number): void => {
    onChange(v)
    onCommit(v)
  }
  return (
    <SliderField
      label={label}
      labelNode={<HintLabel text={label} hint={hint} />}
      modified={defaultValue !== undefined && value !== defaultValue}
      onReset={defaultValue === undefined ? undefined : () => commit(defaultValue)}
      resetLabel={t("masking.mask-sliders.reset", { label })}
      value={
        <NumberField
          aria-label={t("masking.mask-sliders.value", { label })}
          className="w-14"
          min={min}
          max={max}
          step={step}
          decimals={decimals}
          value={value}
          onScrubChange={setSuppressMaskOverlay}
          onValueChange={onChange}
          onValueCommit={commit}
        />
      }
    >
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        origin={defaultValue}
        // The overlay hides for exactly the length of a gesture: the slider guarantees a matching false for every true
        // (commit, Escape or unmount), so it can never stay hidden (SRS-CTL-009).
        onScrubChange={setSuppressMaskOverlay}
        onValueChange={([v]) => onChange(v)}
        onValueCommit={([v]) => commit(v)}
        aria-label={label}
      />
    </SliderField>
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
    <SliderField
      label={label}
      labelNode={<HintLabel text={label} hint={hint} />}
      value={<span className="text-xs tabular-nums text-foreground">{Math.round(value)}</span>}
    >
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={1}
        onValueChange={([v]) => onChange(v)}
        aria-label={label}
      />
    </SliderField>
  )
}
