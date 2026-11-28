import { useId } from "react"
import { cn } from "@/shared/helpers/cn.helper"
import type { SwatchPickerProps } from "./types/swatch-picker.types"

/**
 * A colour choice in a radio group (design-system/components/SwatchPicker): 32 px circles with a 44 px touch target,
 * 4 px apart, wrapping. Chosen: a two-layer ring (2 px page background, 2 px foreground), not the accent.
 * @param props - The group name, swatches, chosen value and change callback.
 * @returns The picker.
 */
export function SwatchPicker({
  label,
  options,
  value,
  onChange,
  disabled
}: Readonly<SwatchPickerProps>): React.JSX.Element {
  const name = useId()
  return (
    <fieldset aria-label={label} className="m-0 flex min-w-0 flex-wrap items-center gap-1 border-0 p-0">
      {options.map(o => (
        <label key={o.value} className="relative inline-flex size-11 flex-none items-center justify-center">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            disabled={disabled}
            aria-label={o.label}
            onChange={() => onChange(o.value)}
            className="peer absolute inset-0 m-0 cursor-pointer opacity-0 disabled:cursor-default"
          />
          <span
            aria-hidden
            style={o.color ? { background: o.color } : undefined}
            className={cn(
              "pointer-events-none size-8 rounded-full shadow-[inset_0_0_0_1px_var(--border)] peer-checked:shadow-[inset_0_0_0_1px_var(--border),0_0_0_2px_var(--bg),0_0_0_4px_var(--fg)] peer-focus-visible:shadow-[0_0_0_2px_var(--focus-inner),0_0_0_4px_var(--focus-outer)] peer-disabled:opacity-50",
              !o.color &&
                "bg-[linear-gradient(to_top_right,transparent_calc(50%-0.75px),var(--danger)_50%,transparent_calc(50%+0.75px)),var(--surface-3)]"
            )}
          />
        </label>
      ))}
    </fieldset>
  )
}
