import type { ColorLabel } from "@/shared/entities/image-record/index"

export const LABEL_DOT_CLASSES: Record<Exclude<ColorLabel, "none">, string> = {
  red: "bg-label-red",
  yellow: "bg-label-yellow",
  green: "bg-label-green",
  blue: "bg-label-blue",
  purple: "bg-label-purple"
}
