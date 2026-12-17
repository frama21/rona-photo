import { del, get, keys } from "idb-keyval"
import { beforeEach, describe, it, expect, vi } from "bun:test"
import { mockModule, mocked } from "@/test/mock-module"

await mockModule("idb-keyval", () => ({
  createStore: () => ({}),
  set: vi.fn(async () => {
    throw null // what Safari private browsing rejects with for a Blob
  }),
  get: vi.fn(),
  del: vi.fn(),
  keys: vi.fn()
}))

beforeEach(() => vi.clearAllMocks())

describe("idbFiles.write", () => {
  it("turns a null rejection into a typed error (ADR-0058: core carries no words)", async () => {
    const { idbFiles } = await import("../../../services/idb-client.service")
    const err = await idbFiles.write("k", new Blob(["x"])).catch(e => e)
    expect(err).toMatchObject({ name: "IdbWriteError", code: "idb-write-failed", message: "idb-write-failed" })
  })

  it("words the error as the app says", async () => {
    const { IdbWriteError, idbFiles } = await import("../../../services")
    const asCode = IdbWriteError.describe
    IdbWriteError.describe = reason => `Storage refused${reason}`
    await expect(idbFiles.write("k", new Blob(["x"]))).rejects.toThrow("Storage refused")
    IdbWriteError.describe = asCode
  })
})

describe("idbFiles reading and deleting", () => {
  it("reads and deletes by key", async () => {
    const { idbFiles, idbKV } = await import("../../../services/idb-client.service")
    mocked(get).mockResolvedValue("text")
    expect(await idbFiles.read("p/a")).toBe("text")
    await idbFiles.delete("p/a")
    await idbKV.delete("k")
    expect(mocked(del).mock.calls.map(c => c[0])).toEqual(["p/a", "k"])
  })

  it("finds and deletes only the string keys under a prefix", async () => {
    const { idbFiles } = await import("../../../services/idb-client.service")
    mocked(keys).mockResolvedValue(["p/a", "pp/b", "p/c", 7])
    expect(await idbFiles.keysWithPrefix("p/")).toEqual(["p/a", "p/c"])
    await idbFiles.deleteWithPrefix("p/")
    expect(mocked(del).mock.calls.map(c => c[0])).toEqual(["p/a", "p/c"])
  })
})
