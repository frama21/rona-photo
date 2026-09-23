export type {
  ProjectDB,
  ProjectMode,
  ProjectSettings,
  Collection,
  KeywordSet,
  SmartCollection,
  SmartRule,
  SmartRuleField,
  SmartRuleOp,
  RecentProject
} from "./model/types"
export { matchesRule, evaluateSmartCollection, defaultSmartCollections } from "./lib/smart-collection"
export { buildProjectDB, DB_VERSION, type ProjectDbSource } from "./lib/build"
export {
  CURRENT_SCHEMA,
  MIGRATIONS,
  migrateProjectDB,
  schemaVersionOf,
  type Migration,
  type MigrationResult
} from "./lib/migrate"
