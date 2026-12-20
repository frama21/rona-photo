import { COLOR_LABELS } from "@/core/entities/image-record"

export const FLAG_OPTIONS = [
  { value: "pick", labelKey: "common.picked" },
  { value: "none", labelKey: "common.unflagged" },
  { value: "reject", labelKey: "common.rejected" }
] as const

/** The label chips of the filter: the five presets, then `custom` (any hex colour). */
export const LABEL_CHIPS = [...COLOR_LABELS, "custom"] as const
