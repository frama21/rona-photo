import type { Migration } from "@/shared/entities/project-db/types/migrate.types"

/**
 * Schema evolution of the project database (SRS-DAT-002…005, ADR-0008).
 *
 * `schemaVersion` is an additive field: a database without it is version 1 (everything written by v1.x). The string
 * `version` field (DB_VERSION) is untouched, so v1.3 keeps opening files written by v2. Migrations are forward-only,
 * pure and idempotent, and only ever ADD optional fields with defaults — never rename or remove (rollback guarantee).
 */
export const CURRENT_SCHEMA = 2

export const MIGRATIONS: readonly Migration[] = [
  // v2 introduces the explicit schema version itself; no data changes.
  { from: 1, to: 2, up: db => ({ ...db, schemaVersion: 2 }) }
]
