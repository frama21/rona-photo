import type { ColorLabel } from "@/shared/entities/image-record/index"

// Loads the first time it is opened, not with Develop.

export const LABEL_BG: Record<Exclude<ColorLabel, "none">, string> = {
  red: "bg-label-red",
  yellow: "bg-label-yellow",
  green: "bg-label-green",
  blue: "bg-label-blue",
  purple: "bg-label-purple"
}

export const GAP = 8
