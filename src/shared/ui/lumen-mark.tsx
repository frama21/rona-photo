import { useId } from "react"
import { cn } from "../lib/cn"

/**
 * The LUMEN brand (doc 03 §2): a "lens of light" mark — two overlapping rings whose overlap is the lumen — and a
 * wordmark drawn from strokes, so no font file is needed and it renders the same everywhere. Geometry is copied from
 * docs/revamp/assets/brand; the overlap gradient is the one place brand colour is not a design token (the mark must
 * look identical on any surface and accent). Rings use `currentColor`; decorative by default (aria-hidden) — pair with
 * a visible or labelled name.
 */
const OVERLAP = "M32 14.77 A19 19 0 0 0 32 49.23 A19 19 0 0 0 32 14.77 Z"

export function LumenMark({
  size = 24,
  className,
  mono = false
}: {
  size?: number
  className?: string
  /** One colour (currentColor) instead of the blue overlap gradient. */
  mono?: boolean
}) {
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

const LETTERS: Array<[number, string]> = [
  [0, "M2 2 V26 H19"],
  [30, "M2 2 V17 A9 9 0 0 0 20 17 V2"],
  [61, "M2 26 V2 L14 18 L26 2 V26"],
  [98, "M20 2 H2 V26 H20 M2 14 H17"],
  [129, "M2 26 V2 L22 26 V2"]
]

/** "LUMEN", stroke-drawn. Height follows `height`; the aspect ratio is fixed (157 × 32). */
export function LumenWordmark({
  height = 16,
  className,
  decorative = false
}: {
  height?: number
  className?: string
  /** Hide from assistive tech when the name is already in text next to it. */
  decorative?: boolean
}) {
  return (
    <svg
      width={(height * 157) / 32}
      height={height}
      viewBox="0 0 157 32"
      fill="none"
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": "LUMEN" })}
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

/** Horizontal lockup: mark + wordmark (top bar, Welcome). */
export function LumenLogo({ height = 22, className }: { height?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center", className)} style={{ gap: height * 0.36 }}>
      <LumenMark size={height} />
      <LumenWordmark height={height * 0.66} />
    </span>
  )
}
