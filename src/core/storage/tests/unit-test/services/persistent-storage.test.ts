import { describe, it, expect, vi, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { requestPersistentStorage } from "../../../services/storage.service"

/**
 * Installs a fake `navigator.storage`.
 * @param storage - The fake.
 */
function withStorage(storage: unknown): void {
  stubGlobal("navigator", { ...navigator, storage })
}

describe("requestPersistentStorage", () => {
  afterEach(() => unstubAllGlobals())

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
  afterEach(() => unstubAllGlobals())

  it("is ready although the browser refuses the request to keep the data", async () => {
    resetModules()
    const persist = vi.fn(() => Promise.reject(new Error("denied")))
    withStorage({ persist })
    const { initStorage, storageBackend } = await import("../../../services/storage-backend.service")
    await expect(initStorage()).resolves.toBeUndefined()
    await initStorage()
    expect(persist).toHaveBeenCalledTimes(1)
    expect(storageBackend()).toBe("idb")
  })
})
