import { Flag, X } from "lucide-react"
import type { ImageRecord, Rating } from "@/core/entities/image-record"
import { COLOR_LABELS, toColorLabel } from "@/core/entities/image-record"
import { SegmentedControl, SwatchPicker } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { labelCss } from "../helpers"
import { RatingStars } from "./RatingStars"

/**
 * The "Catalog" group of the metadata panel (design-system/components/MetadataPanel): three stacked fields, Rating
 * (editable stars), Label (swatches and a custom colour) and Flag (segmented). The caller saves a change at once; a readonly or corrupt
 * shared catalog disables all three and still shows the values.
 * @param props - The photo and what to do on a change.
 * @param props.image - The photo.
 * @param props.locked - The catalog cannot be written.
 * @param props.onRating - Called with the new rating.
 * @param props.onLabel - Called with the new label.
 * @param props.onFlag - Called with the new flag.
 * @returns The three fields.
 */
export function CatalogControls({
  image,
  locked,
  onRating,
  onLabel,
  onFlag
}: Readonly<{
  image: ImageRecord
  locked: boolean
  onRating: (r: Rating) => void
  onLabel: (l: ImageRecord["colorLabel"]) => void
  onFlag: (f: ImageRecord["flag"]) => void
}>): React.JSX.Element {
  const t = useT()
  const field = "flex flex-col gap-1 text-[13px] leading-[18px]"
  return (
    <div className="flex flex-col gap-3">
      <div className={field}>
        <span className="text-muted-foreground">{t("common.rating")}</span>
        <span className="-ml-1">
          <RatingStars plain rating={image.rating} onChange={onRating} readOnly={locked} />
        </span>
      </div>
      <div className={field}>
        <span className="text-muted-foreground">{t("common.label")}</span>
        <SwatchPicker
          label={t("common.label")}
          disabled={locked}
          value={image.colorLabel}
          custom
          compact
          onChange={v => onLabel(toColorLabel(v))}
          options={[
            { value: "none", label: t("catalog.no-label") },
            ...COLOR_LABELS.map(l => ({
              value: l,
              label: t(`metadata.color-label.${l}`),
              color: labelCss(l)
            }))
          ]}
        />
      </div>
      <div className={field}>
        <span className="text-muted-foreground">{t("common.flag")}</span>
        <SegmentedControl
          fill
          label={t("common.flag")}
          disabled={locked}
          value={image.flag}
          onChange={v => onFlag(v as ImageRecord["flag"])}
          options={[
            { value: "none", label: t("catalog.flag-none") },
            { value: "pick", label: t("common.picked"), icon: <Flag size={14} aria-hidden /> },
            { value: "reject", label: t("common.rejected"), icon: <X size={14} aria-hidden /> }
          ]}
        />
      </div>
    </div>
  )
}
