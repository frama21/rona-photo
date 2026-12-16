/** At most LINEAR_CACHE_MAX RAW linear sources stay on disk per project, the most recently used ones (ADR-0033). */
import { describe, it, expect, vi, beforeEach } from "vitest"

const state = vi.hoisted(() => ({
  catalog: { projectId: "p", images: [] as Array<{ id: string; isRaw: boolean; processed?: boolean }> }
}))
vi.mock("@/app/stores", () => ({ useAppStore: { getState: () => state } }))
const deleted: string[] = []
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: {
    deleteAsset: async (_p: string, _k: string, name: string) => {
      deleted.push(name)
    }
  }
}))

const KEY = "rona:linear-lru:p"
const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `r${from + i}`)

beforeEach(() => {
  vi.resetModules()
  deleted.length = 0
  localStorage.clear()
  state.catalog.images = []
  state.catalog.projectId = "p"
  vi.unstubAllGlobals()
})

const load = () => import("@/shared/services/processing/services/linear-cache.service")

describe("trimLinearCache", () => {
  it("keeps the 20 most recently used and deletes the oldest linear file, never its 8-bit preview", async () => {
    localStorage.setItem(KEY, JSON.stringify(ids(20)))
    const { trimLinearCache } = await load()
    await trimLinearCache("p", "new")
    expect(deleted).toEqual(["r0-pv2.lin"])
    const order = JSON.parse(localStorage.getItem(KEY)!)
    expect(order).toHaveLength(20)
    expect(order.at(-1)).toBe("new")
  })

  it("a use moves a photo to the newest end, so the next eviction takes another", async () => {
    localStorage.setItem(KEY, JSON.stringify(ids(20)))
    const { trimLinearCache } = await load()
    await trimLinearCache("p", "r0")
    expect(deleted).toEqual([])
    await trimLinearCache("p", "new")
    expect(deleted).toEqual(["r1-pv2.lin"])
  })

  it("a project from before the limit takes every RAW as cached and keeps the last 20", async () => {
    state.catalog.images = [...ids(74).map(id => ({ id, isRaw: true })), { id: "jpg", isRaw: false }]
    const { trimLinearCache } = await load()
    await trimLinearCache("p")
    expect(deleted).toHaveLength(54)
    expect(deleted[0]).toBe("r0-pv2.lin")
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(ids(20, 54))
  })

  it("deletes nothing when the browser refuses localStorage (no order, no eviction)", async () => {
    state.catalog.images = ids(30).map(id => ({ id, isRaw: true }))
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied")
    })
    const { trimLinearCache } = await load()
    await trimLinearCache("p", "x")
    expect(deleted).toEqual([])
    setItem.mockRestore()
  })
})

describe("trimLinearCache — byte budget (ADR-0050)", () => {
  const SIZE_KEY = "rona:linear-size:p"
  const MB = 1e6
  /** A browser that reports `quota` bytes: the budget is a tenth of it (at most 2 GB). */
  const withQuota = (quota: number) =>
    vi.stubGlobal("navigator", { ...navigator, storage: { estimate: async () => ({ quota }) } })

  it("takes a tenth of the quota, and never more than 2 GB", async () => {
    const { linearCacheBudget } = await load()
    withQuota(50_000 * MB)
    expect(await linearCacheBudget()).toBe(2 * 1024 ** 3)
    withQuota(10_000 * MB)
    expect(await linearCacheBudget()).toBe(1000 * MB)
  })

  it("keeps the old count limit when the browser reports no quota", async () => {
    vi.stubGlobal("navigator", { ...navigator, storage: {} })
    const { linearCacheBudget } = await load()
    expect(await linearCacheBudget()).toBeNull()
  })

  it("evicts least recently used files until the cache fits, taking unedited photos before edited ones", async () => {
    withQuota(1000 * MB) // 100 MB budget = 10 files of 10 MB
    localStorage.setItem(KEY, JSON.stringify(ids(10)))
    localStorage.setItem(SIZE_KEY, JSON.stringify(Object.fromEntries(ids(10).map(id => [id, 10 * MB]))))
    state.catalog.images = [{ id: "r0", isRaw: true, processed: true }]
    const { trimLinearCache } = await load()
    await trimLinearCache("p", "new", 15 * MB) // 115 MB: two files must go
    expect(deleted).toEqual(["r1-pv2.lin", "r2-pv2.lin"]) // the edited r0 outlives older-but-unedited r1 and r2
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(["r0", ...ids(7, 3), "new"])
  })

  it("falls back to the oldest edited photos when everything is edited, never evicting the one just used", async () => {
    withQuota(100 * MB) // 10 MB budget
    localStorage.setItem(KEY, JSON.stringify(ids(3)))
    localStorage.setItem(SIZE_KEY, JSON.stringify({ r0: 6 * MB, r1: 6 * MB, r2: 6 * MB }))
    state.catalog.images = ids(3).map(id => ({ id, isRaw: true, processed: true }))
    const { trimLinearCache } = await load()
    await trimLinearCache("p", "r0")
    expect(deleted).toEqual(["r1-pv2.lin", "r2-pv2.lin"])
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(["r0"])
  })
})

describe("trimLinearCache — several uses at the same time", () => {
  /** A browser whose quota answer waits for `open`. */
  function gatedQuota() {
    let open!: () => void
    const ready = new Promise<void>(res => (open = res))
    vi.stubGlobal("navigator", {
      ...navigator,
      storage: { estimate: () => ready.then(() => ({ quota: 1e10 })) }
    })
    return open
  }

  it("keeps every photo that was used, with its size", async () => {
    const open = gatedQuota()
    localStorage.setItem(KEY, JSON.stringify(["old"]))
    const { trimLinearCache } = await load()
    const both = Promise.all([trimLinearCache("p", "a", 1), trimLinearCache("p", "b", 2)])
    open()
    await both
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(["old", "a", "b"])
    expect(JSON.parse(localStorage.getItem("rona:linear-size:p")!)).toEqual({ a: 1, b: 2 })
  })

  it("leaves a project alone that is no longer open: the catalog's photos are another project's", async () => {
    state.catalog.images = ids(3).map(id => ({ id, isRaw: true }))
    state.catalog.projectId = "other"
    const { trimLinearCache } = await load()
    await trimLinearCache("p", "a")
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})
