import { IconTooltip } from "./Tooltip"
import * as React from "react"
import { RotateCcw } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helpers"
import type { SliderFieldProps } from "./types/slider-field.types"

/**
 * Lightroom-style slider row (UIUX §4.2): label, reset and value on one line, a full-width track below. The reset
 * button sits just left of the value and fades in only when the value is modified; its space stays reserved so the
 * row never shifts.
 */
export function SliderField({
  label,
  value,
  children,
  leading,
  modified = false,
  onReset,
  resetLabel,
  labelNode,
  className
}: Readonly<SliderFieldProps>): React.JSX.Element {
  return (
    <div className={cn("flex flex-col py-2 pointer-coarse:py-0.5", className)} onDoubleClick={onReset}>
      {/* Fixed 24 px: on touch the value field (36 px) and reset button (40 px) overflow it evenly instead of
          stretching the row. */}
      <div className="flex h-5 items-center gap-1.5 pointer-coarse:h-6">
        {leading}
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground" title={label}>
          {labelNode ?? label}
        </span>
        {onReset && resetLabel ? (
          <IconTooltip label={resetLabel ?? ""}>
            <button
              type="button"
              aria-label={resetLabel}
              onClick={onReset}
              disabled={!modified}
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-[opacity,scale,color] duration-(--dur-base) ease-out hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90 pointer-coarse:size-10",
                modified ? "scale-100 opacity-100" : "pointer-events-none scale-75 opacity-0"
              )}
            >
              <RotateCcw className="size-3.5 pointer-coarse:size-4" aria-hidden="true" />
            </button>
          </IconTooltip>
        ) : null}
        {value}
      </div>
      {/* Touch: the reset button's 40 px and the track's 32 px hit areas overlap the 24 px label row instead of
          stacking under it, so a row is ~50 px instead of ~92 px (compact sheet) without shrinking the targets. */}
      <div className="-mx-1.5 -mt-1 -mb-2 pointer-coarse:-mt-2 pointer-coarse:mb-0 [&_[role=slider]]:px-1.5">
        {children}
      </div>
    </div>
  )
}
