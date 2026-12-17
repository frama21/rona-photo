import { useLayoutEffect, useRef } from "react"
import { cn } from "@/shared/helpers"
import type { SegmentedControlProps } from "./types"

/**
 * 2 to 4 mutually exclusive options, always visible (design-system/components/SegmentedControl): one background that
 * slides to the chosen option (`translateX` + `scaleX`, not `left`/`width`); with reduced motion it jumps. A `value`
 * that matches no option (nothing chosen yet) shows no background.
 * @param props - The group name, options, chosen value and change callback.
 * @returns The control.
 */
export function SegmentedControl({
  label,
  options,
  value,
  onChange,
  disabled,
  fill
}: Readonly<SegmentedControlProps>): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    /** Moves the thumb under the chosen option. */
    const place = (): void => {
      const t = thumb.current
      if (!t) return
      const on = box.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(value)}"]`)
      // No option chosen (e.g. Healing before a tool is armed): hide the thumb, or it shows at its unplaced 100 px.
      if (!on) {
        t.style.opacity = "0"
        return
      }
      const appearing = t.style.opacity === "0"
      // Coming back from hidden, the thumb appears in place instead of sliding in from where it was last.
      if (appearing) t.style.transition = "none"
      t.style.transform = `translateX(${on.offsetLeft}px) scaleX(${on.offsetWidth / 100})`
      if (appearing) {
        t.style.opacity = ""
        // The transition comes back a frame later, after the jump is painted (a forced reflow here is compiled away).
        requestAnimationFrame(() => (t.style.transition = ""))
      }
    }
    place()
    // The options resize with the container (fill, a panel resize, a language switch): keep the thumb on the choice.
    const ro = box.current && typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null
    if (box.current) ro?.observe(box.current)
    return () => ro?.disconnect()
  }, [value, options])
  return (
    <div // NOSONAR: <fieldset> is not a reliable flex/@container host (UA min-width and layout quirks) for the sliding thumb
      ref={box}
      role="group"
      aria-label={label}
      className={cn(
        "relative max-w-full gap-0.5 rounded-md border border-border bg-surface-1 p-0.5",
        fill ? "@container flex w-full" : "inline-flex"
      )}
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
            "relative inline-flex h-7 min-w-0 items-center gap-1 whitespace-nowrap rounded-[6px] px-2 text-sm font-medium transition-colors duration-(--dur-base) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 pointer-coarse:min-h-11",
            fill && "flex-1 basis-0 justify-center px-1",
            o.value === value ? "text-foreground" : "text-muted-foreground"
          )}
          title={o.label}
        >
          {/* In a narrow filled control (under 16rem, e.g. the 240 px Info panel) the label needs the room more than the icon. */}
          {fill && o.icon ? <span className="hidden shrink-0 @min-[16rem]:inline-flex">{o.icon}</span> : o.icon}
          <span className="min-w-0 truncate">{o.label}</span>
        </button>
      ))}
    </div>
  )
}
