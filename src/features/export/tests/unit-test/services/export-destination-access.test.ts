import { describe, it, expect, vi, beforeEach } from "vitest"

const fs = vi.hoisted(() => ({
  ensureHandlePermission: vi.fn(),
  pickDirectory: vi.fn()
}))
vi.mock("@/core/storage/helpers/directory-files.helpers", async importOriginal => ({
  ...(await importOriginal<object>()),
  ensureHandlePermission: fs.ensureHandlePermission
}))
vi.mock("@/shared/helpers/file-dialogs.helpers", async importOriginal => ({
  ...(await importOriginal<object>()),
  pickDirectory: fs.pickDirectory
}))

vi.mock("@/core/storage/services/storage.service", async importOriginal => {
  const real = await importOriginal<{ storage: object }>()
  return { ...real, storage: { ...real.storage, kv: { get: vi.fn(), set: vi.fn() } } }
})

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
