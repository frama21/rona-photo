import type { SmartRuleField, SmartRuleOp } from "@/shared/entities/project-db"

export interface RuleDraft {
  field: SmartRuleField
  op: SmartRuleOp
  value: string
}
