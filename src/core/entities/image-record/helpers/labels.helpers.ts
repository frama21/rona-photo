import type { ColorLabel, LabelFilter } from "../types"
import { COLOR_LABELS } from "@/core/entities/image-record/constants"
import { isHexColor, type PresetLabel } from "@/core/entities/label-color"

/**
 * True for one of the five named labels (not "none", not a hex colour, not arbitrary text).
 * @param value - The value to check.
 * @returns True for a preset label.
 */
export function isPresetLabel(value: unknown): value is PresetLabel {
  return typeof value === "string" && (COLOR_LABELS as readonly string[]).includes(value)
}

/**
 * True for a real label: one of the five names or a canonical hex colour (not "none", not arbitrary text).
 * @param value - The value to check.
 * @returns True for a real colour label.
 */
export function isColorLabel(value: unknown): value is Exclude<ColorLabel, "none"> {
  return isPresetLabel(value) || isHexColor(value)
}

/**
 * A stored or typed value as a label: itself when it is a real label, else "none" (so an unknown string is dropped).
 * @param value - Any value.
 * @returns The label.
 */
export function toColorLabel(value: unknown): ColorLabel {
  return isColorLabel(value) ? value : "none"
}

/**
 * What a label counts as in the label filter and in smart rules: itself, or `custom` for any hex colour.
 * @param label - The photo's label.
 * @returns The filter member.
 */
export function labelFilterKey(label: ColorLabel): LabelFilter {
  return isHexColor(label) ? "custom" : label
}
