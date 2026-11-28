import { useLayoutEffect, useRef } from "react"
import { cn } from "@/shared/helpers/cn.helper"
import type { SegmentedControlProps } from "./types/segmented-control.types"

/**
 * 2 to 4 mutually exclusive options, always visible (design-system/components/SegmentedControl): one background that
 * slides to the chosen option (`translateX` + `scaleX`, not `left`/`width`); with reduced motion it jumps.
 * @param props - The group name, options, chosen value and change callback.
 * @returns The control.
 */
export function SegmentedControl({
  label,
  options,
  value,
  onChange,
  disabled
}: Readonly<SegmentedControlProps>): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const on = box.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(value)}"]`)
    if (!on || !thumb.current) return
    thumb.current.style.transform = `translateX(${on.offsetLeft}px) scaleX(${on.offsetWidth / 100})`
  }, [value, options])
  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      className="relative inline-flex gap-0.5 rounded-md border border-border bg-surface-1 p-0.5"
    >
      <span
        ref={thumb}
        aria-hidden
        className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 w-[100px] origin-left rounded-[6px] bg-surface-3 transition-transform duration-(--dur-base) ease-in-out motion-reduce:transition-none"
      />
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          data-key={o.value}
          disabled={disabled}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative inline-flex h-7 items-center gap-1 rounded-[6px] px-2 text-sm font-medium transition-colors duration-(--dur-base) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 pointer-coarse:min-h-11",
            o.value === value ? "text-foreground" : "text-muted-foreground"
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  )
}
