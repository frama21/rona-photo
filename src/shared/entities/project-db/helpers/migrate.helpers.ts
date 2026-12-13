import type { ProjectDB } from "../types/project-db.types"
import { CURRENT_SCHEMA, MIGRATIONS } from "@/shared/entities/project-db/constants/migrate.constants"
import type { Migration, MigrationResult } from "@/shared/entities/project-db/types/migrate.types"

/**
 * Version stored in a database; absent or malformed means 1.
 * @param db - The stored database.
 * @returns The schema version.
 */
export function schemaVersionOf(db: { schemaVersion?: unknown }): number {
  const v = db.schemaVersion
  return typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : 1
}

/**
 * Brings a stored database up to the current schema. A database written by a newer build is returned untouched as `newer` (opened read-only).
 * @param raw - The stored database.
 * @param migrations - The migration steps (injectable for tests).
 * @param current - The current schema version.
 * @returns The migrated database with the steps applied, or the `newer` result.
 */
export function migrateProjectDB(
  raw: ProjectDB,
  migrations: readonly Migration[] = MIGRATIONS,
  current: number = CURRENT_SCHEMA
): MigrationResult {
  const from = schemaVersionOf(raw)
  if (from > current) return { status: "newer", db: raw, version: from }

  let db = raw
  let version = from
  const applied: number[] = []
  while (version < current) {
    const step = migrations.find(m => m.from === version)
    if (!step) throw new Error(`No migration registered from schema ${version}`)
    db = step.up(db)
    version = step.to
    applied.push(step.to)
  }
  return { status: "ok", db, from, applied }
}
