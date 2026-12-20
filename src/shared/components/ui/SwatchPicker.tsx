import { useId, useRef, useState } from "react"
import { Plus } from "lucide-react"
import { isHexColor, PICKER_START_COLOR, type HexColor } from "@/core/entities/label-color"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { ColorPicker } from "./ColorPicker"
import { NO_COLOR, RAINBOW_RING } from "./constants"
import { Popover, PopoverContent, PopoverTrigger } from "./Popover"
import type { SwatchPickerProps } from "./types"

/**
 * A colour choice in a radio group (design-system/components/SwatchPicker): 32 px circles 4 px apart with a 44 px touch target
 * (the input reaches 6 px past the circle, so the gap stays 4 px), wrapping. Chosen: a two-layer ring (2 px page background, 2 px foreground), not the accent.
 * With `custom`, the last cell is a rainbow ring that opens the colour picker in a popover. With `compact` the circles are 22 px,
 * 8 px apart, on one line spread across the column, and a finger gets no larger target.
 * @param props - The group name, swatches, chosen value and change callback.
 * @returns The picker.
 */
export function SwatchPicker({
  label,
  options,
  value,
  onChange,
  disabled,
  custom,
  compact
}: Readonly<SwatchPickerProps>): React.JSX.Element {
  const name = useId()
  const t = useT()
  const [open, setOpen] = useState(false)
  // The colour the picker opens on, and the colour being previewed (a drag or typing, not saved yet).
  const [from, setFrom] = useState<HexColor>(PICKER_START_COLOR)
  const [preview, setPreview] = useState<HexColor | null>(null)
  const draft = useRef<HexColor | null>(null)
  const cell = compact ? "size-[22px]" : "size-8"
  const grow = compact ? "" : "pointer-coarse:-inset-1.5"
  const isCustom = isHexColor(value) && !options.some(o => o.value === value)
  const shown = preview ?? (isCustom ? value : null)

  /**
   * Opens or closes the popover. Closing saves a colour that was previewed but not committed (outside click, the
   * trigger, focus leaving); Escape instead drops it. Anything already committed stays.
   * @param next - Whether the popover is now open.
   * @param escape - Whether Escape closed it.
   */
  const toggle = (next: boolean, escape: boolean) => {
    if (next) setFrom(isCustom ? value : PICKER_START_COLOR)
    else if (!escape && draft.current) onChange(draft.current)
    draft.current = null
    setPreview(null)
    setOpen(next)
  }

  return (
    <fieldset
      aria-label={label}
      className={cn(
        "m-0 flex min-w-0 items-center border-0 p-0",
        compact ? "justify-between gap-2" : "flex-wrap gap-1"
      )}
    >
      {options.map(o => (
        <label key={o.value} className={cn("relative inline-flex flex-none items-center justify-center", cell)}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            disabled={disabled}
            aria-label={o.label}
            onChange={() => onChange(o.value)}
            className={cn("peer absolute inset-0 m-0 cursor-pointer opacity-0 disabled:cursor-default", grow)}
          />
          <span
            aria-hidden
            style={{ background: o.color ?? NO_COLOR }}
            className={cn(
              "pointer-events-none rounded-full shadow-[inset_0_0_0_1px_var(--border)] peer-checked:shadow-[inset_0_0_0_1px_var(--border),0_0_0_2px_var(--bg),0_0_0_4px_var(--fg)] peer-focus-visible:shadow-[0_0_0_2px_var(--focus-inner),0_0_0_4px_var(--focus-outer)] peer-disabled:opacity-50",
              cell
            )}
          />
        </label>
      ))}
      {custom && (
        <Popover open={open} onOpenChange={(next, details) => toggle(next, details.reason === "escape-key")}>
          <span className={cn("relative inline-flex flex-none items-center justify-center", cell)}>
            <PopoverTrigger
              disabled={disabled}
              aria-label={
                shown ? t("ui.swatch-picker.custom-value", { hex: shown }) : t("ui.swatch-picker.custom")
              }
              className={cn(
                "peer absolute inset-0 m-0 cursor-pointer border-0 bg-transparent p-0 opacity-0 disabled:cursor-default",
                grow
              )}
            />
            <span
              aria-hidden
              className={cn(
                "pointer-events-none relative grid place-items-center rounded-full text-muted-foreground peer-focus-visible:shadow-[0_0_0_2px_var(--focus-inner),0_0_0_4px_var(--focus-outer)] peer-disabled:opacity-50",
                shown && "shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--fg)]",
                cell
              )}
            >
              <span
                className={cn(RAINBOW_RING, shown ? "[--ring:2px]" : compact ? "[--ring:4px]" : "[--ring:5px]")}
              />
              {shown ? (
                <span
                  className={cn(
                    "absolute rounded-full shadow-[inset_0_0_0_1px_var(--border)]",
                    compact ? "inset-0.5" : "inset-[3px]"
                  )}
                  style={{ background: shown }}
                />
              ) : (
                <Plus className={cn("relative", compact ? "size-3" : "size-3.5")} />
              )}
            </span>
          </span>
          <PopoverContent
            align="start"
            aria-label={t("ui.swatch-picker.custom")}
            className="w-auto border-0 bg-transparent p-0"
          >
            <ColorPicker
              label={t("ui.swatch-picker.custom")}
              value={from}
              // Escape is handled by the popover (`toggle`: it closes and drops the preview); this only marks it as used, so a floating
              // panel around the swatches stays open.
              onCancel={() => undefined}
              onChange={h => {
                draft.current = h
                setPreview(h)
              }}
              onCommit={h => {
                draft.current = null
                setPreview(h)
                onChange(h)
              }}
            />
          </PopoverContent>
        </Popover>
      )}
    </fieldset>
  )
}
