import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import type { ColorLabelDotProps } from "@/shared/components/rating/types/color-label-dot.types"
import { LABEL_DOT_CLASSES } from "@/shared/components/rating/constants/color-label-dot.constants"

/** Small colored dot representing an image color label; 'none' renders nothing. */
export function ColorLabelDot({ label, size = 8 }: Readonly<ColorLabelDotProps>) {
  const t = useT()

  if (label === "none") return null
  return (
    <span // NOSONAR: a CSS colour dot has no image source for <img>; role="img" + aria-label names it
      role="img"
      aria-label={t("metadata.describe-photo.label", { color: t(`metadata.color-label.${label}`) })}
      title={t("metadata.describe-photo.label", { color: t(`metadata.color-label.${label}`) })}
      className={cn("inline-block shrink-0 rounded-full", LABEL_DOT_CLASSES[label])}
      style={{ width: size, height: size }}
    />
  )
}
