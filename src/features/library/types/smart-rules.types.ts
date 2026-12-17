import type { SmartRuleField, SmartRuleOp } from "@/core/entities/project-db"

export interface RuleDraft {
  field: SmartRuleField
  op: SmartRuleOp
  value: string
}
