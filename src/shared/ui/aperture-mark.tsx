import { cn } from "../lib/cn"

/**
 * The LUMEN aperture mark (Design.md §3). One brand mark, used by the navbar,
 * the Welcome hero, and the route loader — the amber center is the "live light"
 * that ties the wordmark to the accent. Previously duplicated in two widgets.
 *
 * The blades stroke in `currentColor`; the center dot is the sodium accent so
 * the mark reads the same in light and dark. Decorative by default
 * (aria-hidden) — pair it with a visible/labelled wordmark for meaning.
 */
export function ApertureMark({
  size = 24,
  className,
  lit = true
}: {
  size?: number
  className?: string
  /** When false the center dot is neutral (e.g. a disabled/idle state). */
  lit?: boolean
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn("text-foreground", className)}
    >
      <circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" strokeWidth="3" />
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity="0.82">
        <line x1="32" y1="14" x2="41" y2="29" />
        <line x1="47.6" y1="23" x2="35" y2="34.5" />
        <line x1="47.6" y1="41" x2="30.5" y2="37.5" />
        <line x1="32" y1="50" x2="26.5" y2="33.5" />
        <line x1="16.4" y1="41" x2="29" y2="29.5" />
        <line x1="16.4" y1="23" x2="33.5" y2="26.5" />
      </g>
      <circle cx="32" cy="32" r="4.5" fill={lit ? "hsl(var(--selection))" : "currentColor"} />
    </svg>
  )
}
