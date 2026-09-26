import type { ParamMeta } from "@/shared/entities/edit-settings/index"

/**
 * Slider metadata with a step of 1 and no decimals.
 * @param label - The label.
 * @param min - Minimum.
 * @param max - Maximum.
 * @param defaultValue - Default value.
 * @returns The metadata.
 */
export function meta(label: string, min: number, max: number, defaultValue: number): ParamMeta {
  return { label, min, max, step: 1, decimals: 0, defaultValue }
}
