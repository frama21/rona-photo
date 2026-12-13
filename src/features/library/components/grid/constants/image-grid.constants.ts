import type { ThumbSizeSetting, SortField } from "@/app/stores/index"
import type { MessageKey } from "@/shared/i18n/index"

export const TARGET_CELL_WIDTH: Record<ThumbSizeSetting, number> = {
  small: 160,
  medium: 220,
  large: 300
}

/**
 * On phones the desktop target widths would leave one giant cell; scale them
 * down so a narrow screen still shows a real 2–3 column grid.
 */
export const MOBILE_CELL_WIDTH: Record<ThumbSizeSetting, number> = {
  small: 100,
  medium: 130,
  large: 175
}

export const MOBILE_BREAKPOINT = 640

export const THUMB_SIZES: ThumbSizeSetting[] = ["small", "medium", "large"]

export const GAP = 8

export const PADDING = 8

export const META_STRIP = 28

/** Extra scroll room under the last row while photos are selected, so the floating bar never covers a photo. */
export const SELECTION_BAR_SPACE = 72

export const SORT_OPTIONS: { value: SortField; labelKey: MessageKey }[] = [
  { value: "captureDate", labelKey: "library.image-grid.sort-capturedate" },
  { value: "importDate", labelKey: "library.image-grid.sort-importdate" },
  { value: "fileName", labelKey: "common.file-name" },
  { value: "rating", labelKey: "common.rating" },
  { value: "editTime", labelKey: "library.image-grid.sort-edittime" }
]

/** Mobile's shorter sort list (UID §8.1): drops Rating/Custom, relabels a couple of fields. */
export const MOBILE_SORT_OPTIONS: { value: SortField; labelKey: MessageKey }[] = [
  { value: "captureDate", labelKey: "library.image-grid.sort-creationdate" },
  { value: "editTime", labelKey: "library.image-grid.sort-lastmodified" },
  { value: "importDate", labelKey: "library.image-grid.sort-importdate" },
  { value: "fileName", labelKey: "common.file-name" }
]
