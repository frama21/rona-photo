import { describe, it, expect, vi, afterEach } from "vitest"
import { requestPersistentStorage } from "../../../services/storage.service"

/**
 * Installs a fake `navigator.storage`.
 * @param storage - The fake.
 */
function withStorage(storage: unknown): void {
  vi.stubGlobal("navigator", { ...navigator, storage })
}

describe("requestPersistentStorage", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("is true when already persistent, without asking again", async () => {
    const persist = vi.fn()
    withStorage({ persisted: async () => true, persist })
    await expect(requestPersistentStorage()).resolves.toBe(true)
    expect(persist).not.toHaveBeenCalled()
  })

  it("asks, and reports a refusal as false", async () => {
    withStorage({ persisted: async () => false, persist: async () => false })
    await expect(requestPersistentStorage()).resolves.toBe(false)
  })

  it("is null when the browser has no persistence API", async () => {
    withStorage({})
    await expect(requestPersistentStorage()).resolves.toBeNull()
  })

  it("is false when the browser fails to answer", async () => {
    withStorage({ persisted: () => Promise.reject(new Error("denied")), persist: vi.fn() })
    await expect(requestPersistentStorage()).resolves.toBe(false)
  })
})

describe("initStorage", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("is ready although the browser refuses the request to keep the data", async () => {
    vi.resetModules()
    const persist = vi.fn(() => Promise.reject(new Error("denied")))
    withStorage({ persist })
    const { initStorage, storageBackend } = await import("../../../services/storage-backend.service")
    await expect(initStorage()).resolves.toBeUndefined()
    await initStorage()
    expect(persist).toHaveBeenCalledOnce()
    expect(storageBackend()).toBe("idb")
  })
})
