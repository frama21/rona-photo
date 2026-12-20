import { isHexColor } from "@/core/entities/label-color"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { labelName } from "../helpers"
import type { ColorLabelDotProps } from "@/shared/components/rating/types"
import { LABEL_DOT_CLASSES } from "@/shared/components/rating/constants"

/** Small colored dot representing an image color label; 'none' renders nothing. */
export function ColorLabelDot({ label, size = 8 }: Readonly<ColorLabelDotProps>) {
  const t = useT()

  if (label === "none") return null
  const name = t("metadata.describe-photo.label", { color: labelName(label, t) })
  return (
    <span // NOSONAR: a CSS colour dot has no image source for <img>; role="img" + aria-label names it
      role="img"
      aria-label={name}
      title={name}
      className={cn("inline-block shrink-0 rounded-full", !isHexColor(label) && LABEL_DOT_CLASSES[label])}
      style={{ width: size, height: size, ...(isHexColor(label) && { backgroundColor: label }) }}
    />
  )
}
