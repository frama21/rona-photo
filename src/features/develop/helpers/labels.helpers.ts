/** English labels that come from engine data (slider metadata, crop presets…) → catalogue keys. */

import type { t as Translate } from "@/shared/i18n"
import { LABELS } from "@/features/develop/constants/labels.constants"

/**
 * Translated label for engine-owned English text; text that is not in the table (ratios like "3:2") passes through.
 * @param t - The translate function.
 * @param label - The English label.
 * @returns The translated label.
 */
export function labelOf(t: typeof Translate, label: string): string {
  const key = LABELS[label]
  return key ? t(key) : label
}
