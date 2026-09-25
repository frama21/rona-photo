import type { ColorLabel } from "@/shared/entities/image-record"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"

interface ColorLabelDotProps {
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
  const t = useT()

  if (label === "none") return null
  return (
    <span
      role="img"
      aria-label={t("metadata.describe-photo.label", { color: t(`metadata.color-label.${label}`) })}
      title={t("metadata.describe-photo.label", { color: t(`metadata.color-label.${label}`) })}
      className={cn("inline-block shrink-0 rounded-full", LABEL_DOT_CLASSES[label])}
      style={{ width: size, height: size }}
    />
  )
}
