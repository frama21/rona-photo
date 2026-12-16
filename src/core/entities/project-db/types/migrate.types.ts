import type { ProjectDB } from "./project-db.types"

export interface Migration {
  readonly from: number
  readonly to: number
  /** Pure: returns a new object, never mutates its input. Running it twice must equal running it once. */
  up(db: ProjectDB): ProjectDB
}

export type MigrationResult =
  | { status: "ok"; db: ProjectDB; from: number; applied: number[] }
  /** Written by a newer build than this one: open read-only and never write (SRS-DAT-004). */
  | { status: "newer"; db: ProjectDB; version: number }
