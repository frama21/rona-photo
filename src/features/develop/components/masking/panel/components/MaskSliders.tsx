import * as React from "react"
import { NumberField, Slider, SliderField, Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores"
import { useInteractionScrub } from "../../../../hooks"

/**
 * Label that reveals a short explanation on hover — the dotted underline is
 * the only hint it needs; no one has to be told to hover it first.
 */
function HintLabel({ text, hint }: Readonly<{ text: string; hint?: string }>): React.JSX.Element {
  if (!hint) return <span className="text-sm font-medium text-foreground">{text}</span>
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="cursor-help text-sm font-medium text-foreground">{text}</span>} />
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
}: Readonly<{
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
}>): React.JSX.Element {
  const setSuppressMaskOverlay = useEditorStore(s => s.setSuppressMaskOverlay)
  const scrubDraft = useInteractionScrub()
  /**
   * Hides the mask overlay and renders a draft for exactly the length of a gesture.
   * @param scrubbing - Whether a gesture is running.
   */
  const setScrubbing = (scrubbing: boolean): void => {
    setSuppressMaskOverlay(scrubbing)
    scrubDraft(scrubbing)
  }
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
          className="-mr-1 w-14 text-[13px]"
          min={min}
          max={max}
          step={step}
          decimals={decimals}
          value={value}
          onScrubChange={setScrubbing}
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
        onScrubChange={setScrubbing}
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
}: Readonly<{
  label: string
  hint: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
}>): React.JSX.Element {
  return (
    <SliderField
      label={label}
      labelNode={<HintLabel text={label} hint={hint} />}
      value={
        <span className="text-[13px] tabular-nums text-muted-foreground pointer-coarse:text-base">
          {Math.round(value)}
        </span>
      }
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
