/** Persistence scheduling of v1.3.0 (SRS-DAT-006, SRS-CON-014, SRS-NFR-020). Contract for app/persistence (WP-1.4). */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { resetStore, writeProjectDB } from "../../../../test/store-test-utils"
import { buildProjectDB } from "@/shared/entities/project-db"
import { useAppStore } from "@/app/stores"
import {
  flushProjectSave,
  persistedProjectChanged,
  registerDirHandleResolver,
  scheduleProjectSave,
  startPersistence
} from "@/app/stores/persistence/services/db-sync.service"
import { makeImageRecord } from "../../../../test/factories"
import { DB_VERSION } from "@/app/config"

let store: ReturnType<typeof resetStore>
const status = () => store.getState().status.dbSaveStatus

/** Loads a project with `n` images (cheap records) and leaves the debounce clean. */
function withImages(n: number, mode: "opfs" | "directory" = "opfs") {
  store.getState().catalog.setProject({
    id: "p1",
    name: "Big",
    mode,
    createdAt: "x",
    settings: { mode, previewResolution: 1920, writeSidecars: true },
    images: Array.from({ length: n }, (_, i) => makeImageRecord(`i${i}`)),
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: [],
    thumbSigs: {}
  })
}

let stop: () => void
beforeEach(() => {
  vi.useFakeTimers()
  store = resetStore(["a"])
  registerDirHandleResolver(() => null)
  stop = startPersistence(useAppStore)
})
afterEach(() => {
  stop()
  vi.useRealTimers()
})

describe("buildProjectDB", () => {
  it("is null without a project and otherwise mirrors the catalog with the DB version", () => {
    expect(buildProjectDB(store.getState().catalog, "T")).toMatchObject({
      version: DB_VERSION,
      id: "p1",
      name: "Test"
    })
    expect(buildProjectDB(store.getState().catalog, "T")!.images).toHaveLength(1)
    store.getState().catalog.closeProject()
    expect(buildProjectDB(store.getState().catalog, "T")).toBeNull()
  })
})

describe("debounce and status", () => {
  it("waits 1 s, reports saving then saved, and coalesces bursts", async () => {
    scheduleProjectSave()
    scheduleProjectSave()
    expect(status()).toBe("saving")
    await vi.advanceTimersByTimeAsync(999)
    expect(writeProjectDB).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
    expect(status()).toBe("saved")
  })

  it.each([
    [2001, 2000],
    [5001, 3000]
  ])("stretches the delay for large catalogs (%i images -> %i ms)", async (n, delay) => {
    withImages(n)
    // Loading over the previous test's project of the same id counts as photos added: let that save land first.
    await vi.advanceTimersByTimeAsync(0)
    writeProjectDB.mockClear()
    scheduleProjectSave()
    await vi.advanceTimersByTimeAsync(delay - 1)
    expect(writeProjectDB).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
  })

  it("photos added to the open project (an import batch) are saved at once, not after the debounce", async () => {
    withImages(1)
    await vi.advanceTimersByTimeAsync(0)
    writeProjectDB.mockClear()
    store.getState().catalog.addImages([makeImageRecord("new")], "p1")
    await vi.advanceTimersByTimeAsync(0)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
  })

  it("immediate save skips the debounce", async () => {
    scheduleProjectSave(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
  })

  it("flushProjectSave writes a pending save now, and does nothing when nothing is pending", async () => {
    flushProjectSave()
    await vi.advanceTimersByTimeAsync(0)
    expect(writeProjectDB).not.toHaveBeenCalled()
    scheduleProjectSave()
    flushProjectSave()
    await vi.advanceTimersByTimeAsync(0)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
  })

  it("a failing write leaves the status at error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined)
    writeProjectDB.mockRejectedValueOnce(new Error("disk full"))
    scheduleProjectSave(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(status()).toBe("error")
    spy.mockRestore()
  })
})

describe("directory mode (SRS-CON-014)", () => {
  it("without a reachable folder handle nothing is written and the status is error (no OPFS fallback)", async () => {
    withImages(1, "directory")
    scheduleProjectSave(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(writeProjectDB).not.toHaveBeenCalled()
    expect(status()).toBe("error")
  })

  it("with a handle the DB is written through it", async () => {
    const handle = {} as FileSystemDirectoryHandle
    registerDirHandleResolver(id => (id === "p1" ? handle : null))
    withImages(1, "directory")
    scheduleProjectSave(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(writeProjectDB).toHaveBeenCalledWith("p1", expect.objectContaining({ id: "p1" }), handle)
  })
})

describe("the store drives saving (SRS-ARC-007)", () => {
  const cat = () => store.getState().catalog

  it("a change to a persisted part schedules one debounced save", async () => {
    cat().setRating(["a"], 3)
    cat().setRating(["a"], 4)
    expect(writeProjectDB).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
  })

  it("transient state never persists: selection, filter, sort, view", async () => {
    cat().selectImage("a")
    cat().setFilter({ minRating: 2 })
    cat().setSort({ direction: "asc" })
    cat().setView("survey")
    await vi.advanceTimersByTimeAsync(5000)
    expect(writeProjectDB).not.toHaveBeenCalled()
  })

  it("an unchanged thumbnail signature does not save", async () => {
    cat().setThumbSig("a", "s1")
    await vi.advanceTimersByTimeAsync(1000)
    writeProjectDB.mockClear()
    cat().setThumbSig("a", "s1")
    await vi.advanceTimersByTimeAsync(2000)
    expect(writeProjectDB).not.toHaveBeenCalled()
  })

  it("opening or closing a project is not an edit", async () => {
    cat().closeProject()
    withImages(3) // opens a project again (null -> p1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(writeProjectDB).not.toHaveBeenCalled()
  })

  it("closing with a save pending writes the OLD project immediately from its own snapshot", async () => {
    cat().setRating(["a"], 5)
    cat().closeProject()
    await vi.advanceTimersByTimeAsync(0)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
    const written = writeProjectDB.mock.calls[0] as unknown as [string, { images: Array<{ rating: number }> }]
    expect(written[0]).toBe("p1")
    expect(written[1].images[0].rating).toBe(5)
    await vi.advanceTimersByTimeAsync(5000)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
  })

  it("edits written into a catalog record reach disk (Develop mirrors its edits there)", async () => {
    store.setState(s => {
      s.catalog.images[0].editSettings.exposure = 0.5
    })
    await vi.advanceTimersByTimeAsync(1000)
    expect(writeProjectDB).toHaveBeenCalledTimes(1)
  })

  it("persistedProjectChanged compares the persisted references of the same project only", () => {
    const s = store.getState()
    expect(persistedProjectChanged(s, s)).toBe(false)
    expect(persistedProjectChanged({ ...s, catalog: { ...s.catalog, images: [] } }, s)).toBe(true)
    expect(persistedProjectChanged({ ...s, catalog: { ...s.catalog, projectId: "other", images: [] } }, s)).toBe(
      false
    )
    expect(persistedProjectChanged({ ...s, catalog: { ...s.catalog, selectedImageIds: ["a"] } }, s)).toBe(false)
  })
})
