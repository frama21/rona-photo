import type { ColorLabel } from "../types/image-record.types"
import { COLOR_LABELS } from "@/shared/entities/image-record/constants/labels.constants"

/**
 * True for one of the five real labels (not "none", not arbitrary text).
 * @param value - The value to check.
 * @returns True for a real colour label.
 */
export function isColorLabel(value: unknown): value is Exclude<ColorLabel, "none"> {
  return typeof value === "string" && (COLOR_LABELS as readonly string[]).includes(value)
}
