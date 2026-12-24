/**
 * Moving a folder project to another device (ADR-0027): "Open folder" must load the `.rona-db.json` it finds — edits,
 * history, presets, collections — and never overwrite it, whatever this device's storage looks like.
 */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetModules } from "@/test/modules"
import { makeDb } from "../../../../test/compat/corpus"

const writeProjectDB = vi.fn(async () => undefined)
const backupProjectDB = vi.fn(async () => undefined)
// The recent list reads its key-value store directly, not through the storage facade.
await mockModule("idb-keyval", () => import("../../../../test/fake-idb"))
await mockModule("@/core/storage/services/storage.service", () => ({
  initStorage: async () => undefined,
  storage: {
    projectDBVersion: async () => "1:1",
    writeProjectDB: (...a: unknown[]) => writeProjectDB(...(a as [])),
    backupProjectDB: (...a: unknown[]) => backupProjectDB(...(a as [])),
    readProjectDB: vi.fn(async () => null),
    releaseUrls: vi.fn(),
    kv: { get: vi.fn(async () => []), set: vi.fn(async () => undefined) }
  }
}))

const dirFiles = new Map<string, string>()
let scanned: Array<{ relativePath: string; file: { name: string; size: number } }> = []
const dir = {
  name: "Shoot",
  async getFileHandle(name: string, opts?: { create?: boolean }) {
    if (!dirFiles.has(name)) {
      if (!opts?.create) throw new DOMException("nope", "NotFoundError")
      dirFiles.set(name, "")
    }
    return {
      getFile: async () => ({ text: async () => dirFiles.get(name) ?? "" }),
      createWritable: async () => ({
        write: async (d: string) => void dirFiles.set(name, String(d)),
        close: async () => undefined
      })
    }
  }
} as unknown as FileSystemDirectoryHandle

await mockModule("@/shared/helpers/file-dialogs.helpers", async importOriginal => ({
  ...importOriginal,
  pickDirectory: async () => dir
}))
await mockModule("@/core/storage/helpers/filesystem-api.helpers", async importOriginal => ({
  ...importOriginal,
  scanDirectory: async () => scanned,
  persistDirectoryHandle: async () => undefined,
  loadDirectoryHandle: async () => null // a device that has never seen this project
}))

const MAIN = ".rona-db.json"

/** The folder as another device left it: a DB with edited photos, files with different mtimes/handles. */
function seed(db: Record<string, unknown>) {
  dirFiles.clear()
  dirFiles.set(MAIN, JSON.stringify(db))
  const images = db.images as Array<{ relativePath: string; fileName: string; fileSize: number }>
  scanned = images.map(i => ({ relativePath: i.relativePath, file: { name: i.fileName, size: i.fileSize } }))
}

async function openFolder() {
  resetModules()
  const { openProjectFromDirectory } = await import("@/shared/services/catalog/services/project.service")
  const { useAppStore } = await import("@/app/stores")
  return { outcome: await openProjectFromDirectory(), catalog: () => useAppStore.getState().catalog }
}

beforeEach(() => {
  writeProjectDB.mockClear()
  backupProjectDB.mockClear()
})

describe("Open folder on a fresh device", () => {
  it("restores every edit, history entry, preset and collection and does not touch the DB file", async () => {
    const db = makeDb(20)
    seed(db)
    const before = dirFiles.get(MAIN)
    const { outcome, catalog } = await openFolder()

    expect(outcome).toMatchObject({ kind: "restored", readOnly: false })
    const c = catalog()
    expect<unknown>(c.projectId).toBe(db.id)
    expect(c.images).toHaveLength(20)
    expect(c.images.filter(i => i.processed)).toHaveLength(2)
    expect(c.images[0].history).toHaveLength(1)
    expect(c.images[0].editSettings.exposure).toBe(0.35)
    expect([c.collections.length, c.presets.length, c.exportPresets.length]).toEqual([1, 2, 2])
    expect(c.keywordSets).toHaveLength(1)
    expect(outcome && outcome.kind === "restored" && outcome.reconcile.toImport).toEqual([])
    expect(writeProjectDB).not.toHaveBeenCalled()
    expect(dirFiles.get(MAIN)).toBe(before)
  })

  it("keeps a one-time copy of the foreign database and flags files gone from disk as missing", async () => {
    const db = makeDb(6)
    seed(db)
    scanned = scanned.slice(1) // one photo not on this device's copy
    const { outcome, catalog } = await openFolder()
    expect(dirFiles.get(`${MAIN}.foreign.bak`)).toBe(JSON.stringify(db))
    expect(catalog().images.filter(i => i.missing)).toHaveLength(1)
    expect(outcome && outcome.kind === "restored" && outcome.reconcile.missing).toBe(1)
  })

  it("never overwrites a truncated database: nothing opens and nothing is written", async () => {
    seed(makeDb(3))
    dirFiles.set(MAIN, '{"id":"x","images":[{"id"')
    const { outcome, catalog } = await openFolder()
    expect(outcome).toEqual({ kind: "corrupt" })
    expect(catalog().projectId).toBeNull()
    expect(writeProjectDB).not.toHaveBeenCalled()
    expect(dirFiles.get(MAIN)).toBe('{"id":"x","images":[{"id"')
  })

  it("an empty file is treated as unreadable, not as a new project", async () => {
    seed(makeDb(3))
    dirFiles.set(MAIN, "")
    expect((await openFolder()).outcome).toEqual({ kind: "corrupt" })
    expect(writeProjectDB).not.toHaveBeenCalled()
  })

  it("recovers from the .bak when the main file is truncated", async () => {
    const db = makeDb(4)
    seed(db)
    dirFiles.set(`${MAIN}.bak`, JSON.stringify(db))
    dirFiles.set(MAIN, "{ trunc")
    const { outcome, catalog } = await openFolder()
    expect(outcome).toMatchObject({ kind: "restored" })
    expect(catalog().images).toHaveLength(4)
  })

  it("a database from a newer build opens read-only", async () => {
    seed({ ...makeDb(3), schemaVersion: 999 })
    const { outcome, catalog } = await openFolder()
    expect(outcome).toMatchObject({ kind: "restored", readOnly: true })
    expect(catalog().readOnly).toBe(true)
    expect(writeProjectDB).not.toHaveBeenCalled()
    expect(dirFiles.has(`${MAIN}.foreign.bak`)).toBe(false)
  })

  it("only a folder with no database becomes a new project", async () => {
    dirFiles.clear()
    scanned = []
    const { outcome, catalog } = await openFolder()
    expect(outcome).toMatchObject({ kind: "new" })
    // Counted for this project only: an autosave still pending from an earlier test may land here on a busy machine.
    const writes = (writeProjectDB.mock.calls as unknown[][]).filter(([id]) => id === catalog().projectId)
    expect(writes).toHaveLength(1)
  })
})
