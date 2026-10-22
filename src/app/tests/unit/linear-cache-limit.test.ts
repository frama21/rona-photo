/** At most LINEAR_CACHE_MAX RAW linear sources stay on disk per project, the most recently used ones (ADR-0033). */
import { describe, it, expect, vi, beforeEach } from "vitest"

const state = vi.hoisted(() => ({ catalog: { images: [] as Array<{ id: string; isRaw: boolean }> } }))
vi.mock("@/app/stores", () => ({ useAppStore: { getState: () => state } }))
const deleted: string[] = []
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: {
    deleteAsset: async (_p: string, _k: string, name: string) => {
      deleted.push(name)
    }
  }
}))

const KEY = "lumen:linear-lru:p"
const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `r${from + i}`)

beforeEach(() => {
  vi.resetModules()
  deleted.length = 0
  localStorage.clear()
  state.catalog.images = []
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
