import { describe, it, expect, vi, afterEach } from "vitest"
import { requestPersistentStorage } from "@/core/storage/services/storage.service"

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
})
