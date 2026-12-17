/** The linear cache keeps its limit with the catalog and the key-value store it is handed (no store, no localStorage). */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"

const deleteAsset = vi.fn(async (..._a: unknown[]) => undefined)
const readAsset = vi.fn(async (..._a: unknown[]) => null as Blob | null)
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { deleteAsset: (...a: unknown[]) => deleteAsset(...a), readAsset: (...a: unknown[]) => readAsset(...a) }
}))
const decode = vi.fn(async (..._a: unknown[]) => null as object | null)
await mockModule("@/core/codecs/decode/services/linear-worker-client.service", () => ({
  decodeLinearCacheOffThread: (...a: unknown[]) => decode(...a)
}))

import { createLinearCache, linearCacheBudget } from "../../../services/linear-cache.service"

const map = new Map<string, string>()
const kv = { get: (k: string) => map.get(k) ?? null, set: (k: string, v: string) => void map.set(k, v) }

beforeEach(() => {
  map.clear()
  deleteAsset.mockClear()
})

describe("createLinearCache", () => {
  it("evicts the least recently used file of the named project", async () => {
    map.set("rona:linear-lru:p", JSON.stringify(Array.from({ length: 20 }, (_, i) => `r${i}`)))
    await createLinearCache({ imagesOf: () => [], kv }).trim("p", "new")
    expect(deleteAsset.mock.calls).toEqual([["p", "previews", "r0-pv2.lin", "preview"]])
  })

  it("leaves a project alone whose photos it is not given", async () => {
    await createLinearCache({ imagesOf: () => null, kv }).trim("p", "a")
    expect(map.size).toBe(0)
  })
})

describe("linearCacheBudget (ADR-0050)", () => {
  afterEach(() => unstubAllGlobals())

  const MB = 1e6
  /** A browser that reports `quota` bytes: the budget is a tenth of it (at most 2 GB). */
  const withQuota = (quota: number) =>
    stubGlobal("navigator", { ...navigator, storage: { estimate: async () => ({ quota }) } })

  it("takes a tenth of the quota, and never more than 2 GB", async () => {
    withQuota(50_000 * MB)
    expect(await linearCacheBudget()).toBe(2 * 1024 ** 3)
    withQuota(10_000 * MB)
    expect(await linearCacheBudget()).toBe(1000 * MB)
  })

  it("keeps the old count limit when the browser reports no quota", async () => {
    stubGlobal("navigator", { ...navigator, storage: {} })
    expect(await linearCacheBudget()).toBeNull()
  })
})

describe("damaged bookkeeping and reads", () => {
  const raws = Array.from({ length: 21 }, (_, i) => ({ id: `r${i}`, isRaw: true, processed: false }) as never)
  const lru = () => JSON.parse(map.get("rona:linear-lru:p")!) as string[]

  it.each(["not json", "{}", "null"])(
    "falls back to every RAW of the catalog when the order reads %s",
    async raw => {
      map.set("rona:linear-lru:p", raw)
      map.set("rona:linear-size:p", "also not json")
      await createLinearCache({ imagesOf: () => raws, kv }).trim("p")
      expect(lru()).toHaveLength(20)
      expect(deleteAsset.mock.calls).toEqual([["p", "previews", "r0-pv2.lin", "preview"]])
    }
  )

  it("deletes nothing when the new order cannot be saved", async () => {
    const full = {
      get: kv.get,
      set: () => {
        throw new Error("quota")
      }
    }
    await createLinearCache({ imagesOf: () => raws, kv: full }).trim("p")
    expect(deleteAsset).not.toHaveBeenCalled()
  })

  it("still evicts when only the sizes cannot be saved, and survives a failing delete", async () => {
    const noSizes = {
      get: kv.get,
      set: (k: string, v: string) => {
        if (k.startsWith("rona:linear-size:")) throw new Error("quota")
        kv.set(k, v)
      }
    }
    deleteAsset.mockRejectedValueOnce(new Error("locked"))
    await expect(createLinearCache({ imagesOf: () => raws, kv: noSizes }).trim("p")).resolves.toBeUndefined()
    expect(lru()).not.toContain("r0")
  })

  it("loads a cached linear source and records its use and size", async () => {
    const linear = { kind: "linear" }
    const image = { id: "a", isRaw: true } as never
    const cache = createLinearCache({ imagesOf: () => [], kv })
    expect(await cache.load("p", image)).toBeNull()
    readAsset.mockResolvedValue(new Blob(["1234"]))
    expect(await cache.load("p", image)).toBeNull() // unreadable: not a use
    decode.mockResolvedValue(linear)
    expect<unknown>(await cache.load("p", image)).toBe(linear)
    await cache.trim("p")
    expect(readAsset).toHaveBeenLastCalledWith("p", "previews", "a-pv2.lin", "preview")
    expect(JSON.parse(map.get("rona:linear-size:p")!)).toEqual({ a: 4 })
    expect(lru()).toEqual(["a"])
  })
})
