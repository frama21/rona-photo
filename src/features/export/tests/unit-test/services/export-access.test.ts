/** The export asks for permission from the click: a lapsed folder asks again, a refused one opens the picker. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetStore } from "@/test/store-test-utils"

const ensureHandlePermission = vi.fn<(h: unknown, mode: string) => Promise<boolean>>()
const getProjectDirHandle = vi.fn<(id: string) => unknown>()
const pickExportFolder = vi.fn<() => Promise<FileSystemDirectoryHandle | null>>()
await mockModule("@/core/storage/helpers", async original => ({ ...original, ensureHandlePermission }))
await mockModule("@/shared/services/catalog", async original => ({ ...original, getProjectDirHandle }))
await mockModule("@/features/export/services/export.service", async original => ({
  ...original,
  pickExportFolder
}))

import { bitmapFromUrl, ensureDestinationAccess } from "@/features/export/services/export-access.service"

const folder = { name: "out" } as unknown as FileSystemDirectoryHandle
const picked = { name: "picked" } as unknown as FileSystemDirectoryHandle

beforeEach(() => {
  ensureHandlePermission.mockReset().mockResolvedValue(true)
  getProjectDirHandle.mockReset().mockReturnValue({ name: "project" })
  pickExportFolder.mockReset().mockResolvedValue(picked)
  resetStore(["a"])
})
afterEach(unstubAllGlobals)

describe("ensureDestinationAccess — next to the originals", () => {
  it("asks for write access to the project folder and needs no folder of its own", async () => {
    expect(await ensureDestinationAccess("source", null)).toBeNull()
    expect(getProjectDirHandle).toHaveBeenCalledWith("p1")
    expect(ensureHandlePermission).toHaveBeenCalledWith({ name: "project" }, "readwrite")
  })

  it("refuses when the project folder is not known", async () => {
    getProjectDirHandle.mockReturnValue(null)
    expect(await ensureDestinationAccess("source", null)).toBe(false)
    expect(ensureHandlePermission).not.toHaveBeenCalled()
  })

  it("refuses when the permission is denied or the check fails", async () => {
    ensureHandlePermission.mockResolvedValue(false)
    expect(await ensureDestinationAccess("source", null)).toBe(false)
    ensureHandlePermission.mockRejectedValue(new Error("gone"))
    expect(await ensureDestinationAccess("source", null)).toBe(false)
  })
})

describe("ensureDestinationAccess — other destinations", () => {
  it("needs nothing for a download or a share", async () => {
    expect(await ensureDestinationAccess("downloads", null)).toBeNull()
    expect(await ensureDestinationAccess("share", folder)).toBeNull()
    expect(ensureHandlePermission).not.toHaveBeenCalled()
  })

  it("keeps a remembered folder whose permission is still good", async () => {
    expect(await ensureDestinationAccess("folder", folder)).toBe(folder)
    expect(pickExportFolder).not.toHaveBeenCalled()
  })

  it("opens the picker when the remembered folder's permission lapsed or errors", async () => {
    ensureHandlePermission.mockResolvedValue(false)
    expect(await ensureDestinationAccess("folder", folder)).toBe(picked)
    ensureHandlePermission.mockRejectedValue(new Error("gone"))
    expect(await ensureDestinationAccess("folder", folder)).toBe(picked)
  })

  it("opens the picker when no folder was chosen yet, and reports a cancelled picker as false", async () => {
    expect(await ensureDestinationAccess("folder", null)).toBe(picked)
    pickExportFolder.mockResolvedValue(null)
    expect(await ensureDestinationAccess("folder", null)).toBe(false)
  })
})

describe("bitmapFromUrl", () => {
  it("decodes the URL through an image element and returns its bitmap", async () => {
    const decoded: string[] = []
    class FakeImage {
      src = ""
      async decode() {
        decoded.push(this.src)
      }
    }
    const bitmap = { width: 1, height: 1 }
    const createImageBitmap = vi.fn(async (_source: unknown) => bitmap)
    stubGlobal("Image", FakeImage)
    stubGlobal("createImageBitmap", createImageBitmap)
    expect(await bitmapFromUrl("blob:thumb")).toBe(bitmap as unknown as ImageBitmap)
    expect(decoded).toEqual(["blob:thumb"])
    expect(createImageBitmap.mock.calls[0]![0]).toBeInstanceOf(FakeImage)
  })
})
