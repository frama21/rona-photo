import { describe, it, expect, vi } from "vitest"

vi.mock("idb-keyval", () => ({
  createStore: () => ({}),
  set: vi.fn(async () => {
    throw null // what Safari private browsing rejects with for a Blob
  }),
  get: vi.fn(),
  del: vi.fn(),
  keys: vi.fn()
}))

describe("idbFiles.write", () => {
  it("turns a null rejection into a readable Error", async () => {
    const { idbFiles } = await import("@/core/storage/services/idb-client.service")
    await expect(idbFiles.write("k", new Blob(["x"]))).rejects.toThrow(/would not store the file/)
  })
})
