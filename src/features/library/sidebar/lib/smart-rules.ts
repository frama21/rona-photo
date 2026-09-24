import type { MessageKey } from "@shared/i18n"
import type { SmartRuleField, SmartRuleOp } from "@engine/domain/project-db"

export const RULE_FIELDS: { value: SmartRuleField; labelKey: MessageKey }[] = [
  { value: "rating", labelKey: "common.rating" },
  { value: "colorLabel", labelKey: "common.color-label" },
  { value: "flag", labelKey: "common.flag" },
  { value: "iso", labelKey: "common.iso" },
  { value: "camera", labelKey: "common.camera" },
  { value: "lens", labelKey: "common.lens" },
  { value: "keyword", labelKey: "library.smart-rules.field-keyword" },
  { value: "fileName", labelKey: "common.file-name" },
  { value: "isRaw", labelKey: "library.smart-rules.field-israw" },
  { value: "processed", labelKey: "library.smart-rules.field-processed" }
]

export const RULE_OPS: { value: SmartRuleOp; labelKey: MessageKey }[] = [
  { value: "eq", labelKey: "library.smart-rules.op-eq" },
  { value: "neq", labelKey: "library.smart-rules.op-neq" },
  { value: "gt", labelKey: "library.smart-rules.op-gt" },
  { value: "gte", labelKey: "library.smart-rules.op-gte" },
  { value: "lt", labelKey: "library.smart-rules.op-lt" },
  { value: "lte", labelKey: "library.smart-rules.op-lte" },
  { value: "contains", labelKey: "library.smart-rules.op-contains" }
]

export const NUMERIC_FIELDS = new Set<SmartRuleField>(["rating", "iso", "aperture", "focalLength"])
export const BOOLEAN_FIELDS = new Set<SmartRuleField>(["isRaw", "processed"])

export interface RuleDraft {
  field: SmartRuleField
  op: SmartRuleOp
  value: string
}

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
