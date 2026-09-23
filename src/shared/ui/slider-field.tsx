import * as React from "react"
import { RotateCcw } from "lucide-react"

import { cn } from "../lib/cn"

export interface SliderFieldProps {
  label: string
  /** The value readout or editable field, shown at the right of the label row. */
  value: React.ReactNode
  /** The slider itself (full width, below the label row). */
  children: React.ReactNode
  /** Optional marker before the label (e.g. an HSL colour swatch). */
  leading?: React.ReactNode
  /** Whether the value differs from its default — shows the reset button. */
  modified?: boolean
  /** Resets to default; also runs on a double-click anywhere in the field. Omit for no reset button. */
  onReset?: () => void
  resetLabel?: string
  /** Extra layout on the label, e.g. a hint tooltip wrapper. */
  labelNode?: React.ReactNode
  className?: string
}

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
}: SliderFieldProps): React.JSX.Element {
  return (
    <div className={cn("flex flex-col py-1", className)} onDoubleClick={onReset}>
      <div className="flex min-h-6 items-center gap-1.5">
        {leading}
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={label}>
          {labelNode ?? label}
        </span>
        {onReset ? (
          <button
            type="button"
            aria-label={resetLabel}
            title={resetLabel}
            onClick={onReset}
            disabled={!modified}
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-[opacity,scale,color] duration-(--dur-base) ease-out hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90 pointer-coarse:size-10",
              modified ? "scale-100 opacity-100" : "pointer-events-none scale-75 opacity-0"
            )}
          >
            <RotateCcw className="size-3.5 pointer-coarse:size-4" aria-hidden="true" />
          </button>
        ) : null}
        {value}
      </div>
      {children}
    </div>
  )
}
