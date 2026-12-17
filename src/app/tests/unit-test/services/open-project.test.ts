/** Opening a project (SRS-DAT-001…004): what reaches the store, what is backed up, and when it opens read-only. */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetModules } from "@/test/modules"
import { CURRENT_SCHEMA } from "@/core/entities/project-db"
import { makeDb } from "../../../../test/compat/corpus"

const readProjectDB = vi.fn()
const backupProjectDB = vi.fn(async () => undefined)
// The recent list reads its key-value store directly, not through the storage facade.
await mockModule("idb-keyval", () => import("../../../../test/fake-idb"))
await mockModule("@/core/storage/services/storage.service", () => ({
  initStorage: async () => undefined,
  storage: {
    opfsProjectDir: async () => null,
    readProjectDB: (...a: unknown[]) => readProjectDB(...a),
    projectDBVersion: async () => "1:1",
    writeProjectDB: vi.fn(async () => ({ backedUp: true })),
    backupProjectDB: (...a: unknown[]) => backupProjectDB(...(a as [])),
    releaseUrls: vi.fn(),
    kv: { get: vi.fn(async () => []), set: vi.fn(async () => undefined) }
  }
}))
await mockModule("@/core/storage/helpers/filesystem-api.helpers", async importOriginal => ({
  ...importOriginal,
  loadDirectoryHandle: async () => null
}))

const opfsDb = (extra: Record<string, unknown> = {}) => ({ ...makeDb(4, "opfs"), ...extra })

async function open(db: unknown) {
  resetModules()
  readProjectDB.mockResolvedValue(db)
  const { openProject } = await import("@/shared/services/catalog/services/project.service")
  const { useAppStore } = await import("@/app/stores")
  expect(await openProject("p")).toBe(true)
  return useAppStore.getState().catalog
}

beforeEach(() => {
  readProjectDB.mockReset()
  backupProjectDB.mockClear()
})

describe("openProject", () => {
  it("restores keyword sets from the database (v1.3.0 dropped them on every open)", async () => {
    const c = await open(opfsDb())
    expect(c.keywordSets).toEqual([
      { id: expect.any(String), name: "Travel", keywords: ["travel", "travel/indonesia"] }
    ])
  })

  it("loads images, collections, presets and thumbnail signatures", async () => {
    const c = await open(opfsDb())
    expect([c.images.length, c.collections.length, c.presets.length, c.exportPresets.length]).toEqual([4, 1, 2, 2])
    expect(c.thumbSigs).toEqual({ "00000000-0000-4000-8000-000000000000": "sig-a" })
    expect(c.readOnly).toBe(false)
  })

  it("backs up a v1 database before it can be migrated (once per open), and does not for a current one", async () => {
    await open(opfsDb())
    expect(backupProjectDB).toHaveBeenCalledTimes(1)
    expect(
      (backupProjectDB.mock.calls[0] as unknown as [string, { schemaVersion?: number }])[1].schemaVersion
    ).toBeUndefined()
    backupProjectDB.mockClear()
    await open(opfsDb({ schemaVersion: CURRENT_SCHEMA }))
    expect(backupProjectDB).not.toHaveBeenCalled()
  })

  it("opens a database from a newer build read-only and never backs it up or rewrites it", async () => {
    const c = await open(opfsDb({ schemaVersion: CURRENT_SCHEMA + 1 }))
    expect(c.readOnly).toBe(true)
    expect(c.images).toHaveLength(4)
    expect(backupProjectDB).not.toHaveBeenCalled()
  })

  it("returns false when there is no database", async () => {
    resetModules()
    readProjectDB.mockResolvedValue(null)
    const { openProject } = await import("@/shared/services/catalog/services/project.service")
    expect(await openProject("missing")).toBe(false)
  })
})
