/** Persistence scheduling of v1.3.0 (SRS-DAT-006, SRS-CON-014, SRS-NFR-020). Contract for app/persistence (WP-1.4). */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { resetStore, writeProjectDB } from "./store-test-utils"
import { buildProjectDB, flushProjectSave, registerDirHandleResolver, scheduleProjectSave } from "../db-sync"
import { makeImageRecord } from "../../../test/factories"
import { DB_VERSION } from "@shared/config/constants"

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

beforeEach(() => {
  vi.useFakeTimers()
  store = resetStore(["a"])
  registerDirHandleResolver(() => null)
})
afterEach(() => vi.useRealTimers())

describe("buildProjectDB", () => {
  it("is null without a project and otherwise mirrors the catalog with the DB version", () => {
    expect(buildProjectDB(store.getState())).toMatchObject({ version: DB_VERSION, id: "p1", name: "Test" })
    expect(buildProjectDB(store.getState())!.images).toHaveLength(1)
    store.getState().catalog.closeProject()
    expect(buildProjectDB(store.getState())).toBeNull()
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
    scheduleProjectSave()
    await vi.advanceTimersByTimeAsync(delay - 1)
    expect(writeProjectDB).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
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
