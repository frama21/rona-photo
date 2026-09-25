import type { MessageKey } from "@/shared/i18n/index"
import type { CombineMode } from "@/shared/entities/masks/index"

/** Lightroom's mask adjustment groups, as chips on mobile. */
export const MASK_GROUPS: Array<{ id: string; labelKey: MessageKey; keys: readonly string[] }> = [
  {
    id: "light",
    labelKey: "develop.panel.light",
    keys: ["exposure", "contrast", "highlights", "shadows", "whites", "blacks"]
  },
  { id: "color", labelKey: "common.color", keys: ["temp", "tint", "saturation"] },
  { id: "effects", labelKey: "develop.panel.effects", keys: ["clarity"] }
]

export const COMBINE_OPTIONS: Array<{ value: CombineMode; labelKey: MessageKey }> = [
  { value: "new", labelKey: "masking.mask-card.combine-new" },
  { value: "add", labelKey: "masking.mask-card.combine-add" },
  { value: "subtract", labelKey: "masking.mask-card.combine-subtract" },
  { value: "intersect", labelKey: "masking.mask-card.combine-intersect" }
]

/** Short glyph shown on a component card to signal how it folds into its group. */
export const COMBINE_GLYPH: Record<Exclude<CombineMode, "new">, string> = {
  add: "+",
  subtract: "−",
  intersect: "∩"
}
