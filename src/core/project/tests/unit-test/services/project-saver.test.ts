/** core/project's saver on its own: a host holds the project, the engine decides when and whether it is written. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { advanceTimers, waitUntil } from "@/test/wait"
import { createProjectSaver } from "../../../services/project-saver.service"
import type { ProjectState } from "../../../types/edit-change.types"
import { journalSize } from "@/core/storage/services/edit-journal.service"
import { wipeIdb } from "../../../../../test/fake-idb"
import { makeImageRecord } from "../../../../../test/factories"

await mockModule("idb-keyval", () => import("../../../../../test/fake-idb"))
const writeProjectDB = vi.fn(async (..._a: unknown[]) => ({ backedUp: true }))
await mockModule("@/core/storage/services/storage.service", () => ({
  initStorage: async () => undefined,
  storage: { opfsProjectDir: async () => null, writeProjectDB: (...a: unknown[]) => writeProjectDB(...a) }
}))

const state = (): ProjectState => ({
  projectId: "p1",
  projectName: "Trip",
  projectCreatedAt: "c",
  projectSettings: { mode: "opfs", previewResolution: 1920, writeSidecars: false },
  images: [makeImageRecord("a")],
  collections: [],
  smartCollections: [],
  presets: [],
  exportPresets: [],
  keywordSets: [],
  luts: [],
  thumbSigs: {}
})

let now: ProjectState
const status: string[] = []
const external: boolean[] = []
const saver = () =>
  createProjectSaver({
    current: () => now,
    setSaveStatus: s => status.push(s),
    setExternalChange: v => external.push(v),
    debounceMs: 100
  })
/** Applies an edit the way the app's subscription reports it. */
const edit = (s: ReturnType<typeof saver>, patch: Partial<ProjectState>): void => {
  const prev = now
  now = { ...now, ...patch }
  s.changed(now, prev)
}

beforeEach(() => {
  vi.useFakeTimers()
  wipeIdb()
  writeProjectDB.mockClear()
  status.length = external.length = 0
  now = state()
})
afterEach(() => vi.useRealTimers())

describe("createProjectSaver", () => {
  it("writes once after the debounce and only then says saved", async () => {
    const s = saver()
    s.start(now)
    edit(s, { projectName: "A" })
    edit(s, { projectName: "B" })
    expect([s.hasUnsavedChanges(), writeProjectDB.mock.calls.length]).toEqual([true, 0])
    await advanceTimers(100)
    await s.whenSaved()
    expect(writeProjectDB.mock.calls.map(c => (c[1] as { name: string }).name)).toEqual(["B"])
    expect(status.at(-1)).toBe("saved")
    expect(s.hasUnsavedChanges()).toBe(false)
  })

  it("writes nothing while held, and keeps a copy of the held version when the project is left", async () => {
    const s = saver()
    const keepCopy = vi.fn(async () => true)
    s.registerDbWatch({
      stamp: async () => undefined,
      changed: async () => false,
      keepCopy,
      backupFailed: vi.fn()
    })
    s.start(now)
    s.hold(true)
    edit(s, { projectName: "Mine" })
    await advanceTimers(100)
    expect(writeProjectDB).not.toHaveBeenCalled()
    edit(s, { projectId: null, images: [] })
    expect(external).toEqual([false])
    expect(keepCopy).toHaveBeenCalledWith(expect.objectContaining({ name: "Mine" }), null)
  })

  it("never writes a read-only project, and takes a load as no edit", async () => {
    const s = saver()
    now = { ...now, readOnly: true }
    s.start(now)
    edit(s, { projectName: "A" })
    await advanceTimers(100)
    now = { ...now, readOnly: false }
    s.loadWithoutSaving(() => edit(s, { images: [] }))
    await advanceTimers(100)
    expect(writeProjectDB).not.toHaveBeenCalled()
  })
})

describe("createProjectSaver when a project is already left", () => {
  it.each([
    ["kept as a copy, so its journal is settled", true, 0],
    ["not kept, so its journal stays", false, 1]
  ])("a version that lost against the disk is %s", async (_name, kept, entries) => {
    const s = saver()
    const keepCopy = vi.fn(async (..._a: unknown[]) => kept)
    s.registerDbWatch({
      stamp: async () => undefined,
      changed: async () => true,
      keepCopy,
      backupFailed: vi.fn()
    })
    s.start(now)
    edit(s, { projectName: "Mine" })
    edit(s, { projectId: null, images: [] })
    await s.whenSaved()
    expect(keepCopy).toHaveBeenCalledWith(expect.objectContaining({ name: "Mine" }), null)
    expect(writeProjectDB).not.toHaveBeenCalled()
    expect(external).toEqual([])
    await waitUntil(async () => expect(await journalSize()).toBe(entries), { interval: 1 })
  })

  it("a write that blows up before it starts does not stop the later ones", async () => {
    const s = saver()
    now = { ...now, projectSettings: { ...now.projectSettings!, mode: "directory" } }
    const resolve = vi.fn(() => null as FileSystemDirectoryHandle | null)
    resolve.mockImplementationOnce(() => {
      throw new Error("handle gone")
    })
    s.registerDirHandleResolver(resolve)
    s.start(now)
    s.schedule(true)
    await s.whenSaved()
    expect(status).not.toContain("saved")
    resolve.mockReturnValue({} as FileSystemDirectoryHandle)
    edit(s, { projectName: "A" })
    await advanceTimers(100)
    await s.whenSaved()
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
    expect(status.at(-1)).toBe("saved")
  })
})
