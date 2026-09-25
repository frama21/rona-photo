import type { ColorLabel } from "../types/image-record.types"

/** The five assignable colour labels ("none" is the absence of one). The single list: import, seeding and UI derive from it. */
export const COLOR_LABELS: readonly Exclude<ColorLabel, "none">[] = ["red", "yellow", "green", "blue", "purple"]

/**
 * True for one of the five real labels (not "none", not arbitrary text).
 * @param value - The value to check.
 * @returns True for a real colour label.
 */
export function isColorLabel(value: unknown): value is Exclude<ColorLabel, "none"> {
  return typeof value === "string" && (COLOR_LABELS as readonly string[]).includes(value)
}
