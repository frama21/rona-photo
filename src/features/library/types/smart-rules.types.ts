import type { SmartRuleField, SmartRuleOp } from "@/shared/entities/project-db/index"

export interface RuleDraft {
  field: SmartRuleField
  op: SmartRuleOp
  value: string
}
