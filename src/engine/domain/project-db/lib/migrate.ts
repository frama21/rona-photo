import type { ProjectDB } from "../model/types"

/**
 * Schema evolution of the project database (SRS-DAT-002…005, ADR-0008).
 *
 * `schemaVersion` is an additive field: a database without it is version 1 (everything written by v1.x). The string
 * `version` field (DB_VERSION) is untouched, so v1.3 keeps opening files written by v2. Migrations are forward-only,
 * pure and idempotent, and only ever ADD optional fields with defaults — never rename or remove (rollback guarantee).
 */
export const CURRENT_SCHEMA = 2

export interface Migration {
  readonly from: number
  readonly to: number
  /** Pure: returns a new object, never mutates its input. Running it twice must equal running it once. */
  up(db: ProjectDB): ProjectDB
}

export const MIGRATIONS: readonly Migration[] = [
  // v2 introduces the explicit schema version itself; no data changes.
  { from: 1, to: 2, up: db => ({ ...db, schemaVersion: 2 }) }
]

export type MigrationResult =
  | { status: "ok"; db: ProjectDB; from: number; applied: number[] }
  /** Written by a newer build than this one: open read-only and never write (SRS-DAT-004). */
  | { status: "newer"; db: ProjectDB; version: number }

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
