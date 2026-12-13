import { cn } from "@/shared/helpers/cn.helpers"
import { LETTERS, MARK, MARK_SMALL, SMALL_MARK_BELOW, WORDMARK_WIDTH } from "./constants/rona-mark.constants"

export function RonaMark({
  size = 24,
  className,
  pieceClassName,
  mono = false
}: Readonly<{
  size?: number
  className?: string
  /** Extra classes for the ember piece (the launcher animates it into its corner). */
  pieceClassName?: string
  /** One colour (currentColor) instead of the ember light. */
  mono?: boolean
}>) {
  const m = size < SMALL_MARK_BELOW ? MARK_SMALL : MARK
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      aria-hidden="true"
      className={cn("text-foreground", className)}
    >
      <path d={m.frame} fill="currentColor" />
      <circle
        cx={m.cx}
        cy={m.cy}
        r={m.r}
        className={cn(mono ? "fill-current" : "fill-brand-ember", pieceClassName)}
      />
    </svg>
  )
}

/** "rona" as outlines. Height follows `height`; the aspect ratio is fixed (386 × 108). */
export function RonaWordmark({
  height = 16,
  className,
  decorative = false
}: Readonly<{
  height?: number
  className?: string
  /** Hide from assistive tech when the name is already in text next to it. */
  decorative?: boolean
}>) {
  return (
    <svg
      width={(height * WORDMARK_WIDTH) / 108}
      height={height}
      viewBox={`0 0 ${WORDMARK_WIDTH} 108`}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": "RONA" })}
      className={cn("text-foreground", className)}
    >
      <g transform="translate(2 4)" fill="currentColor">
        {LETTERS.map(([x, parts]) => (
          <g key={x} transform={`translate(${x} 0)`}>
            {parts.map(([d, evenodd]) => (
              <path key={d} d={d} fillRule={evenodd ? "evenodd" : undefined} />
            ))}
          </g>
        ))}
      </g>
    </svg>
  )
}
