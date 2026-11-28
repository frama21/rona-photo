import type { ImageRecord } from "@/shared/entities/image-record"
import { COLOR_LABELS } from "@/shared/entities/image-record"
import { useAppStore } from "@/app/stores"
import { RatingStars } from "@/shared/components/rating"
import { SegmentedControl, SwatchPicker } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/**
 * The "Catalog" group of the metadata panel (design-system/components/MetadataPanel): three stacked fields, Rating
 * (editable stars), Label (swatches) and Flag (segmented). A change saves at once and applies to every selected
 * photo when this one is part of the selection. A readonly or corrupt shared catalog disables all three.
 * @param props - The photo being shown.
 * @param props.image - The photo.
 * @returns The three fields.
 */
export function CatalogControls({ image }: Readonly<{ image: ImageRecord }>): React.JSX.Element {
  const t = useT()
  const locked = useAppStore(s => s.catalog.catalogStatus === "readonly" || s.catalog.catalogStatus === "corrupt")
  /**
   * The photos a change applies to.
   * @returns The selection when it holds this photo, else this photo.
   */
  const ids = (): string[] => {
    const { selectedImageIds } = useAppStore.getState().catalog
    return selectedImageIds.includes(image.id) && selectedImageIds.length > 1 ? selectedImageIds : [image.id]
  }
  /**
   * The catalog slice (read at call time).
   * @returns Its actions.
   */
  const catalog = () => useAppStore.getState().catalog
  const field = "flex flex-col gap-1 text-[13px] leading-[18px]"
  return (
    <div className="flex flex-col gap-2">
      <div className={field}>
        <span className="text-muted-foreground">{t("common.rating")}</span>
        <span className="-ml-1">
          <RatingStars rating={image.rating} onChange={r => catalog().setRating(ids(), r)} readOnly={locked} />
        </span>
      </div>
      <div className={field}>
        <span className="text-muted-foreground">{t("common.color-label-2")}</span>
        <SwatchPicker
          label={t("common.color-label-2")}
          disabled={locked}
          value={image.colorLabel}
          onChange={v => catalog().setColorLabel(ids(), v as ImageRecord["colorLabel"])}
          options={[
            { value: "none", label: t("catalog.no-label") },
            ...COLOR_LABELS.map(l => ({
              value: l,
              label: t(`metadata.color-label.${l}`),
              color: `var(--label-${l})`
            }))
          ]}
        />
      </div>
      <div className={field}>
        <span className="text-muted-foreground">{t("common.flag")}</span>
        <SegmentedControl
          label={t("common.flag")}
          disabled={locked}
          value={image.flag}
          onChange={v => catalog().setFlag(ids(), v as ImageRecord["flag"])}
          options={[
            { value: "none", label: t("catalog.flag-none") },
            { value: "pick", label: t("common.picked") },
            { value: "reject", label: t("common.rejected") }
          ]}
        />
      </div>
    </div>
  )
}
