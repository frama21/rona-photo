import type { SmartRuleField } from "@/shared/entities/project-db"
import { NUMERIC_FIELDS, BOOLEAN_FIELDS } from "@/features/library/constants/smart-rules.constants"

/**
 * Converts a typed rule value to the field's type (boolean, number or text).
 * @param field - The rule field.
 * @param raw - The typed value.
 * @returns The typed value.
 */
export function coerceRuleValue(field: SmartRuleField, raw: string): string | number | boolean {
  if (BOOLEAN_FIELDS.has(field)) return raw.trim().toLowerCase() === "true"
  if (NUMERIC_FIELDS.has(field)) return Number(raw)
  return raw
}
