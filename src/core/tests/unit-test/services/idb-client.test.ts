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
  it("turns a null rejection into a typed error (ADR-0058: core carries no words)", async () => {
    const { idbFiles } = await import("@/core/storage/services/idb-client.service")
    const err = await idbFiles.write("k", new Blob(["x"])).catch(e => e)
    expect(err).toMatchObject({ name: "IdbWriteError", code: "idb-write-failed", message: "idb-write-failed" })
  })

  it("words the error as the app says", async () => {
    const { IdbWriteError, idbFiles } = await import("@/core/storage/services")
    const asCode = IdbWriteError.describe
    IdbWriteError.describe = reason => `Storage refused${reason}`
    await expect(idbFiles.write("k", new Blob(["x"]))).rejects.toThrow("Storage refused")
    IdbWriteError.describe = asCode
  })
})
