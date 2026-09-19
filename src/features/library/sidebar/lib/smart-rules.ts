import type { SmartRuleField, SmartRuleOp } from "@engine/domain/project-db"

export const RULE_FIELDS: { value: SmartRuleField; label: string }[] = [
  { value: "rating", label: "Rating" },
  { value: "colorLabel", label: "Color Label" },
  { value: "flag", label: "Flag" },
  { value: "iso", label: "ISO" },
  { value: "camera", label: "Camera" },
  { value: "lens", label: "Lens" },
  { value: "keyword", label: "Keyword" },
  { value: "fileName", label: "File Name" },
  { value: "isRaw", label: "Is RAW" },
  { value: "processed", label: "Processed" }
]

export const RULE_OPS: { value: SmartRuleOp; label: string }[] = [
  { value: "eq", label: "is" },
  { value: "neq", label: "is not" },
  { value: "gt", label: ">" },
  { value: "gte", label: "≥" },
  { value: "lt", label: "<" },
  { value: "lte", label: "≤" },
  { value: "contains", label: "contains" }
]

export const NUMERIC_FIELDS = new Set<SmartRuleField>(["rating", "iso", "aperture", "focalLength"])
export const BOOLEAN_FIELDS = new Set<SmartRuleField>(["isRaw", "processed"])

export interface RuleDraft {
  field: SmartRuleField
  op: SmartRuleOp
  value: string
}

export function coerceRuleValue(field: SmartRuleField, raw: string): string | number | boolean {
  if (BOOLEAN_FIELDS.has(field)) return raw.trim().toLowerCase() === "true"
  if (NUMERIC_FIELDS.has(field)) return Number(raw)
  return raw
}
