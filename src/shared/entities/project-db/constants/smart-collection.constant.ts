import type { BuiltinSmartKey } from "@/shared/entities/project-db/types/smart-collection.types"
import type { SmartRule } from "@/shared/entities/project-db/types/project-db.types"

/** Built-in smart collections: English stored name and rules, plus the key the UI translates them under. */
export const BUILTIN_SMART: ReadonlyArray<{ key: BuiltinSmartKey; name: string; rule: SmartRule }> = [
  { key: "picks", name: "Picks", rule: { field: "flag", op: "eq", value: "pick" } },
  { key: "four-plus-stars", name: "4+ Stars", rule: { field: "rating", op: "gte", value: 4 } },
  { key: "high-iso", name: "High ISO (3200+)", rule: { field: "iso", op: "gte", value: 3200 } },
  { key: "edited", name: "Edited", rule: { field: "processed", op: "eq", value: true } }
]
