import { Flag as FlagIconSvg, Star, X } from "lucide-react"
import type { Flag, ColorLabel, Rating } from "@/shared/entities/image-record"
import { useT } from "@/shared/i18n"
import { CHIP } from "../constants/catalog-chips.constants"

/**
 * The catalog marks on a thumbnail (design-system/components/MediaThumbnail): rating, label and flag as dark chips in
 * the bottom-left corner of the picture, readable on any photo. Nothing renders for a photo with no marks.
 * @param props - The photo's marks.
 * @param props.rating - Stars, 0 to 5.
 * @param props.colorLabel - The colour label.
 * @param props.flag - The flag.
 * @returns The chips, or null.
 */
export function CatalogChips({
  rating,
  colorLabel,
  flag
}: Readonly<{ rating: Rating; colorLabel: ColorLabel; flag: Flag }>): React.JSX.Element | null {
  const t = useT()
  if (rating === 0 && colorLabel === "none" && flag === "none") return null
  return (
    <span className="pointer-events-none absolute inset-x-1.5 bottom-1.5 flex flex-wrap-reverse items-center gap-1">
      {rating > 0 && (
        <span className={CHIP} role="img" aria-label={t("metadata.describe-photo.stars", { count: rating })}>
          <Star aria-hidden className="size-3 fill-current" />
          {rating}
        </span>
      )}
      {colorLabel !== "none" && (
        <span
          className={CHIP}
          role="img"
          aria-label={t("metadata.describe-photo.label", { color: t(`metadata.color-label.${colorLabel}`) })}
        >
          <span className="size-2.5 rounded-full" style={{ background: `var(--label-${colorLabel})` }} />
        </span>
      )}
      {flag !== "none" && (
        <span className={CHIP} role="img" aria-label={t(flag === "pick" ? "common.picked" : "common.rejected")}>
          {flag === "pick" ? <FlagIconSvg aria-hidden className="size-3" /> : <X aria-hidden className="size-3" />}
        </span>
      )}
    </span>
  )
}
