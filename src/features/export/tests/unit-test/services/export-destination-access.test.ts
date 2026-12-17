import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"

const fs = {
  ensureHandlePermission: vi.fn(),
  pickDirectory: vi.fn()
}
await mockModule("@/core/storage/helpers/directory-files.helpers", async importOriginal => ({
  ...importOriginal,
  ensureHandlePermission: fs.ensureHandlePermission
}))
await mockModule("@/shared/helpers/file-dialogs.helpers", async importOriginal => ({
  ...importOriginal,
  pickDirectory: fs.pickDirectory
}))

await mockModule<typeof import("@/core/storage/services/storage.service")>(
  "@/core/storage/services/storage.service",
  async importOriginal => {
    const real = importOriginal
    return { ...real, storage: { ...real.storage, kv: { get: vi.fn(), set: vi.fn() } } }
  }
)

import { ensureDestinationAccess } from "../../../services"

const remembered = { name: "remembered" } as FileSystemDirectoryHandle
const picked = { name: "picked" } as FileSystemDirectoryHandle

describe("ensureDestinationAccess (asked from the Export click)", () => {
  beforeEach(() => {
    fs.ensureHandlePermission.mockReset()
    fs.pickDirectory.mockReset()
  })

  it("keeps a remembered folder whose permission is (re)granted", async () => {
    fs.ensureHandlePermission.mockResolvedValue(true)
    await expect(ensureDestinationAccess("folder", remembered)).resolves.toBe(remembered)
    expect(fs.ensureHandlePermission).toHaveBeenCalledWith(remembered, "readwrite")
    expect(fs.pickDirectory).not.toHaveBeenCalled()
  })

  it("opens the picker when the remembered folder's permission is refused", async () => {
    fs.ensureHandlePermission.mockResolvedValue(false)
    fs.pickDirectory.mockResolvedValue(picked)
    await expect(ensureDestinationAccess("folder", remembered)).resolves.toBe(picked)
  })

  it("opens the picker when no folder was chosen, and reports a cancel as false", async () => {
    fs.pickDirectory.mockResolvedValue(null)
    await expect(ensureDestinationAccess("folder", null)).resolves.toBe(false)
  })

  it("needs nothing for Downloads and Share", async () => {
    await expect(ensureDestinationAccess("downloads", null)).resolves.toBeNull()
    await expect(ensureDestinationAccess("share", null)).resolves.toBeNull()
    expect(fs.ensureHandlePermission).not.toHaveBeenCalled()
  })
})
