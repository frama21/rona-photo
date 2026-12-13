import { Label, Slider } from "@/shared/components/ui"

/**
 * A labelled slider with its numeric readout (watermark opacity and size).
 * @param props - Id, label, aria label, value, range, suffix and change handler.
 * @returns The row.
 */
export function SliderRow({
  id,
  label,
  ariaLabel,
  value,
  min,
  max,
  suffix = "",
  onChange
}: Readonly<{
  id: string
  label: string
  ariaLabel: string
  value: number
  min: number
  max: number
  suffix?: string
  onChange: (v: number) => void
}>) {
  return (
    <div className="flex items-center gap-3">
      <Label className="w-16 shrink-0 text-sm" htmlFor={id}>
        {label}
      </Label>
      <Slider
        id={id}
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
      />
      <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
        {value}
        {suffix}
      </span>
    </div>
  )
}
