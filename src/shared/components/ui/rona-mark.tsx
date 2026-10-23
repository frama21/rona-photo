import { useId } from "react"
import { cn } from "@/shared/helpers/cn.helper"
import { OVERLAP, LETTERS, WORDMARK_WIDTH } from "./constants/rona-mark.constant"

export function RonaMark({
  size = 24,
  className,
  mono = false
}: Readonly<{
  size?: number
  className?: string
  /** One colour (currentColor) instead of the blue overlap gradient. */
  mono?: boolean
}>) {
  const gradient = useId()
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn("text-foreground", className)}
    >
      {!mono && (
        <defs>
          <linearGradient id={gradient} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#8DBBFF" />
            <stop offset="1" stopColor="#2E6BEA" />
          </linearGradient>
        </defs>
      )}
      <circle cx="24" cy="32" r="19" stroke="currentColor" strokeWidth="3.2" />
      <circle cx="40" cy="32" r="19" stroke="currentColor" strokeWidth="3.2" />
      <path d={OVERLAP} fill={mono ? "currentColor" : `url(#${gradient})`} />
    </svg>
  )
}

/** "RONA", stroke-drawn. Height follows `height`; the aspect ratio is fixed (121 × 32). */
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
      width={(height * WORDMARK_WIDTH) / 32}
      height={height}
      viewBox={`0 0 ${WORDMARK_WIDTH} 32`}
      fill="none"
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": "RONA" })}
      className={cn("text-foreground", className)}
    >
      <g
        transform="translate(2 2)"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {LETTERS.map(([x, d]) => (
          <path key={x} transform={`translate(${x} 0)`} d={d} />
        ))}
      </g>
    </svg>
  )
}
