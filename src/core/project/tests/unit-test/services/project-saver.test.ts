/** core/project's saver on its own: a host holds the project, the engine decides when and whether it is written. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { createProjectSaver } from "../../../services/project-saver.service"
import type { ProjectState } from "../../../types/edit-change.types"
import { makeImageRecord } from "../../../../../test/factories"

const writeProjectDB = vi.fn(async (..._a: unknown[]) => ({ backedUp: true }))
vi.mock("@/core/storage/services/storage.service", () => ({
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
    await vi.advanceTimersByTimeAsync(100)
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
    await vi.advanceTimersByTimeAsync(100)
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
    await vi.advanceTimersByTimeAsync(100)
    now = { ...now, readOnly: false }
    s.loadWithoutSaving(() => edit(s, { images: [] }))
    await vi.advanceTimersByTimeAsync(100)
    expect(writeProjectDB).not.toHaveBeenCalled()
  })
})
