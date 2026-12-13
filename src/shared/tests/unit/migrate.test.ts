import { describe, it, expect } from "vitest"
import { migrateProjectDB, schemaVersionOf } from "@/shared/entities/project-db/helpers/migrate.helpers"
import { CURRENT_SCHEMA } from "@/shared/entities/project-db/constants/migrate.constants"
import type { Migration } from "@/shared/entities/project-db/types/migrate.types"
import { buildProjectDB } from "@/shared/entities/project-db/helpers/build.helpers"
import type { ProjectDB } from "@/shared/entities/project-db/types/project-db.types"

const v1 = (extra: Record<string, unknown> = {}): ProjectDB =>
  ({
    version: "1.0.0",
    id: "p",
    name: "n",
    createdAt: "",
    updatedAt: "",
    settings: { mode: "opfs" },
    images: [],
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: [],
    ...extra
  }) as unknown as ProjectDB

describe("schemaVersionOf", () => {
  it("treats absent or malformed versions as 1", () => {
    expect([undefined, "2", 0, -3, 1.5, null, NaN].map(v => schemaVersionOf({ schemaVersion: v }))).toEqual([
      1, 1, 1, 1, 1, 1, 1
    ])
    expect(schemaVersionOf({ schemaVersion: 2 })).toBe(2)
  })
})

describe("migrateProjectDB", () => {
  it("upgrades a v1 database to the current schema without touching any other field, and never mutates its input", () => {
    const raw = v1({ images: [{ id: "a" }], thumbSigs: { a: "s" } })
    const before = JSON.stringify(raw)
    const r = migrateProjectDB(raw)
    expect(r).toMatchObject({ status: "ok", from: 1, applied: [2] })
    if (r.status !== "ok") throw new Error("unreachable")
    expect(r.db.schemaVersion).toBe(CURRENT_SCHEMA)
    const rest: Record<string, unknown> = { ...r.db }
    delete rest.schemaVersion
    expect(rest).toEqual(raw)
    expect(JSON.stringify(raw)).toBe(before)
  })

  it("is idempotent and a no-op for a current database", () => {
    const once = migrateProjectDB(v1())
    if (once.status !== "ok") throw new Error("unreachable")
    const twice = migrateProjectDB(once.db)
    expect(twice).toMatchObject({ status: "ok", from: CURRENT_SCHEMA, applied: [] })
    expect(twice.status === "ok" && twice.db).toEqual(once.db)
  })

  it("reports a database from a newer build so it can be opened read-only", () => {
    const r = migrateProjectDB(v1({ schemaVersion: CURRENT_SCHEMA + 1 }))
    expect(r).toMatchObject({ status: "newer", version: CURRENT_SCHEMA + 1 })
  })

  it("runs a multi-step chain in order and fails loudly on a gap", () => {
    const chain: Migration[] = [
      { from: 1, to: 2, up: db => ({ ...db, schemaVersion: 2, name: db.name + "+2" }) },
      { from: 2, to: 3, up: db => ({ ...db, schemaVersion: 3, name: db.name + "+3" }) }
    ]
    const r = migrateProjectDB(v1({ name: "x" }), chain, 3)
    expect(r).toMatchObject({ status: "ok", applied: [2, 3] })
    expect(r.status === "ok" && r.db.name).toBe("x+2+3")
    expect(() => migrateProjectDB(v1(), [chain[1]], 3)).toThrow(/No migration registered from schema 1/)
  })
})

describe("buildProjectDB", () => {
  it("stamps the current schema and keeps the legacy version tag", () => {
    const db = buildProjectDB(
      {
        projectId: "p",
        projectName: "n",
        projectCreatedAt: "c",
        projectSettings: { mode: "opfs", previewResolution: 1, writeSidecars: true },
        images: [],
        collections: [],
        smartCollections: [],
        presets: [],
        exportPresets: [],
        keywordSets: [],
        luts: [],
        thumbSigs: {}
      },
      "now"
    )
    expect(db).toMatchObject({ version: "1.0.0", schemaVersion: CURRENT_SCHEMA, updatedAt: "now" })
  })
})
