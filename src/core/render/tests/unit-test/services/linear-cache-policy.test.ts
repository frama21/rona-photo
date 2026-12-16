/** The linear cache keeps its limit with the catalog and the key-value store it is handed (no store, no localStorage). */
import { describe, it, expect, vi, beforeEach } from "vitest"

const deleteAsset = vi.fn(async (..._a: unknown[]) => undefined)
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: { deleteAsset: (...a: unknown[]) => deleteAsset(...a) }
}))

import { createLinearCache } from "../../../services/linear-cache.service"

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
