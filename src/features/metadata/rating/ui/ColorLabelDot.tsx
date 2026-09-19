import type { ColorLabel } from "@engine/domain/image-record"
import { cn } from "@shared/lib/cn"

export interface ColorLabelDotProps {
  label: ColorLabel
  /** Diameter in px (default 8). */
  size?: number
}

export const LABEL_DOT_CLASSES: Record<Exclude<ColorLabel, "none">, string> = {
  red: "bg-label-red",
  yellow: "bg-label-yellow",
  green: "bg-label-green",
  blue: "bg-label-blue",
  purple: "bg-label-purple"
}

/** Small colored dot representing an image color label; 'none' renders nothing. */
export function ColorLabelDot({ label, size = 8 }: ColorLabelDotProps) {
  if (label === "none") return null
  return (
    <span
      role="img"
      aria-label={`${label} label`}
      title={`${label} label`}
      className={cn("inline-block shrink-0 rounded-full", LABEL_DOT_CLASSES[label])}
      style={{ width: size, height: size }}
    />
  )
}
