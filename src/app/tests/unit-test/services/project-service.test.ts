/** The project service: folder access on open, files added since, deleting, sidecars and the recent list. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { FakeDir } from "@/test/fake-dir"
import { resetStore } from "@/test/store-test-utils"
import { makeDb } from "../../../../test/compat/corpus"

const readProjectDB = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const deleteProject = vi.fn<(id: string) => Promise<void>>()
// The recent list reads its key-value store directly, not through the storage facade.
await mockModule("idb-keyval", () => import("../../../../test/fake-idb"))
await mockModule("@/core/storage/services/storage.service", () => ({
  initStorage: async () => undefined,
  storage: {
    opfsProjectDir: async () => null,
    projectDBVersion: async () => "1:1",
    readProjectDB: (...a: unknown[]) => readProjectDB(...a),
    writeProjectDB: vi.fn(async () => ({ backedUp: true })),
    backupProjectDB: vi.fn(async () => undefined),
    deleteProject: (id: string) => deleteProject(id),
    releaseUrls: vi.fn(),
    kv: { get: vi.fn(async () => []), set: vi.fn(async () => undefined) }
  }
}))

const folder = new FakeDir("Shoot") as unknown as FileSystemDirectoryHandle
let scanned: Array<{ relativePath: string; file: { name: string; size: number } }> = []
let granted = true
await mockModule("@/core/storage/helpers/filesystem-api.helpers", async importOriginal => ({
  ...importOriginal,
  scanDirectory: async () => scanned,
  persistDirectoryHandle: async () => undefined,
  loadDirectoryHandle: async () =>
    granted ? folder : Object.assign(new FakeDir("Shoot"), { queryPermission: async () => "denied" })
}))

import { readRecents } from "@/core/project"
import { useAppStore } from "@/app/stores"
import {
  deleteProjectById,
  openProject,
  refreshRecentCount,
  takeNewFiles,
  writeSidecar
} from "@/shared/services/catalog/services/project.service"
import { dirHandles, getProjectDirHandle } from "@/shared/services/catalog/services/project-registry.service"

const db = makeDb(3, "directory") as {
  id: string
  images: { relativePath: string; fileName: string; fileSize: number }[]
}
const photos = () =>
  db.images.map(i => ({ relativePath: i.relativePath, file: { name: i.fileName, size: i.fileSize } }))

beforeEach(() => {
  granted = true
  scanned = photos()
  readProjectDB.mockReset().mockImplementation(async () => structuredClone(db))
  deleteProject.mockReset().mockResolvedValue(undefined)
  dirHandles.clear()
})

describe("openProject — a folder project", () => {
  it("hands out the files the folder gained since, once", async () => {
    scanned = [...photos(), { relativePath: "shoot-00/NEW_0001.jpg", file: { name: "NEW_0001.jpg", size: 123 } }]
    expect(await openProject(db.id)).toBe(true)
    expect(takeNewFiles(db.id).map(f => f.relativePath)).toEqual(["shoot-00/NEW_0001.jpg"])
    expect(takeNewFiles(db.id)).toEqual([])
  })

  it("forgets files found new by an earlier open once the folder has none", async () => {
    scanned = [...photos(), { relativePath: "shoot-00/NEW_0001.jpg", file: { name: "NEW_0001.jpg", size: 123 } }]
    await openProject(db.id)
    scanned = photos()
    await openProject(db.id)
    expect(takeNewFiles(db.id)).toEqual([])
  })

  it("has nothing new for a project that was never opened", () => {
    expect(takeNewFiles("never")).toEqual([])
  })

  it("opens from previews, with every photo missing, when the folder's permission is refused", async () => {
    granted = false
    scanned = [...photos(), { relativePath: "shoot-00/NEW_0001.jpg", file: { name: "NEW_0001.jpg", size: 123 } }]
    expect(await openProject(db.id)).toBe(true)
    expect(getProjectDirHandle(db.id)).toBeNull()
    expect(useAppStore.getState().catalog.images.every(i => i.missing)).toBe(true)
    expect(takeNewFiles(db.id)).toEqual([]) // an unreachable folder is not scanned
  })
})

describe("deleteProjectById", () => {
  it("deletes the project's browser storage, leaves the recent list and forgets its folder", async () => {
    await openProject(db.id)
    expect((await readRecents()).map(r => r.id)).toContain(db.id)
    expect(getProjectDirHandle(db.id)).not.toBeNull()
    await deleteProjectById(db.id)
    expect(deleteProject).toHaveBeenCalledWith(db.id)
    expect((await readRecents()).map(r => r.id)).not.toContain(db.id)
    expect(getProjectDirHandle(db.id)).toBeNull()
  })
})

describe("writeSidecar", () => {
  const open = (mode: "opfs" | "directory", writeSidecars: boolean) => {
    resetStore(["a"])
    useAppStore.getState().catalog.setProject({
      id: "p1",
      name: "Test",
      mode,
      settings: { mode, previewResolution: 1920, writeSidecars },
      createdAt: "2026-01-01T00:00:00.000Z",
      images: useAppStore.getState().catalog.images,
      collections: [],
      smartCollections: [],
      presets: [],
      exportPresets: [],
      thumbSigs: {}
    } as never)
    return useAppStore.getState().catalog.images[0]!
  }

  it("writes the sidecar next to the original of a folder project", async () => {
    const image = open("directory", true)
    const dir = new FakeDir()
    dirHandles.set("p1", dir as unknown as FileSystemDirectoryHandle)
    expect(await writeSidecar(image)).toBe(true)
    expect(JSON.parse((await dir.text("a.rona.json"))!)).toMatchObject({ app: "RONA", fileName: "a.jpg" })
  })

  it("writes nothing in browser storage, when sidecars are off, without the folder, or without a project", async () => {
    const dir = new FakeDir()
    dirHandles.set("p1", dir as unknown as FileSystemDirectoryHandle)
    expect(await writeSidecar(open("opfs", true))).toBe(false)
    expect(await writeSidecar(open("directory", false))).toBe(false)
    const image = open("directory", true)
    dirHandles.clear()
    expect(await writeSidecar(image)).toBe(false)
    dirHandles.set("p1", dir as unknown as FileSystemDirectoryHandle)
    useAppStore.setState(useAppStore.getInitialState(), true)
    expect(await writeSidecar(image)).toBe(false)
    expect(dir.files.size).toBe(0)
  })
})

describe("refreshRecentCount", () => {
  it("records the open project's current size in the recent list", async () => {
    resetStore(["a", "b"])
    await refreshRecentCount()
    expect((await readRecents())[0]).toMatchObject({ id: "p1", name: "Test", imageCount: 2 })
  })

  it("leaves the list alone when no project is open", async () => {
    useAppStore.setState(useAppStore.getInitialState(), true)
    const before = await readRecents()
    await refreshRecentCount()
    expect(await readRecents()).toEqual(before)
  })
})
