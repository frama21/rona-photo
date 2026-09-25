import type { SmartRuleField, SmartRuleOp } from "@/shared/entities/project-db/index"
import type { MessageKey } from "@/shared/i18n/index"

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
