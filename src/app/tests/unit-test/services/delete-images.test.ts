/** Permanent deletion erases the source files first, and only the photos that are really gone leave the catalog. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { DELETE_REFUSED } from "@/core/project"
import type { ImageRecord } from "@/core/entities/image-record"

const eraseImage = vi.fn<(...args: unknown[]) => Promise<void>>()
const getProjectDirHandle = vi.fn<(id: string) => unknown>()
await mockModule("@/core/project", async original => ({ ...original, eraseImage }))
await mockModule("@/shared/services/catalog/services/project-registry.service", async original => ({
  ...original,
  getProjectDirHandle
}))

import { useAppStore } from "@/app/stores"
import { deleteImagesFromDisk, rejectedImageIds } from "@/shared/services/catalog/services/delete-images.service"

const catalog = () => useAppStore.getState().catalog
const operations = () => useAppStore.getState().status.operations
const openAs = (mode: "opfs" | "directory") => {
  const c = catalog()
  c.setProject({
    id: "p1",
    name: "Test",
    mode,
    settings: { mode, previewResolution: 1920, writeSidecars: true },
    createdAt: "2026-01-01T00:00:00.000Z",
    images: c.images as ImageRecord[],
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: [],
    thumbSigs: {}
  } as never)
}

beforeEach(() => {
  eraseImage.mockReset().mockResolvedValue(undefined)
  getProjectDirHandle.mockReset().mockReturnValue({ name: "folder" })
  resetStore(["a", "b", "c"])
})

describe("deleteImagesFromDisk", () => {
  it("does nothing for no ids, or for ids that are not in the catalog", async () => {
    expect(await deleteImagesFromDisk([])).toEqual({ deleted: 0, failed: [] })
    expect(await deleteImagesFromDisk(["ghost"])).toEqual({ deleted: 0, failed: [] })
    expect(eraseImage).not.toHaveBeenCalled()
    expect(operations()).toEqual([])
  })

  it("refuses without an open project", async () => {
    useAppStore.setState(useAppStore.getInitialState(), true)
    await expect(deleteImagesFromDisk(["a"])).rejects.toThrow("No project open")
  })

  it("erases each file, drops those photos from the catalog and completes the operation", async () => {
    const result = await deleteImagesFromDisk(["a", "c"])
    expect(result).toEqual({ deleted: 2, failed: [] })
    expect(eraseImage.mock.calls.map(c => (c[1] as ImageRecord).id)).toEqual(["a", "c"])
    expect(eraseImage.mock.calls[0]![0]).toBe("p1")
    expect(eraseImage.mock.calls[0]![2]).toBeNull() // a project in the browser's own storage has no folder handle
    expect(catalog().images.map(i => i.id)).toEqual(["b"])
    expect(operations()[0]).toMatchObject({ state: "done", progress: 100 })
  })

  it("keeps a photo whose file could not be erased, and says why", async () => {
    eraseImage.mockRejectedValueOnce(new Error(DELETE_REFUSED)).mockRejectedValueOnce(new Error("disk full"))
    const result = await deleteImagesFromDisk(["a", "b", "c"])
    expect(result).toEqual({
      deleted: 1,
      failed: [
        { fileName: "a.jpg", reason: "The browser refused to delete this file" },
        { fileName: "b.jpg", reason: "disk full" }
      ]
    })
    expect(catalog().images.map(i => i.id)).toEqual(["a", "b"])
  })

  it("hands the folder of a directory project to the eraser", async () => {
    openAs("directory")
    await deleteImagesFromDisk(["a"])
    expect(getProjectDirHandle).toHaveBeenCalledWith("p1")
    expect(eraseImage.mock.calls[0]![2]).toEqual({ name: "folder" })
  })

  it("refuses a directory project whose folder is not connected, before erasing anything", async () => {
    openAs("directory")
    getProjectDirHandle.mockReturnValue(null)
    await expect(deleteImagesFromDisk(["a"])).rejects.toThrow("not connected")
    expect(eraseImage).not.toHaveBeenCalled()
    expect(catalog().images).toHaveLength(3)
  })

  it("still removes what was erased when something unexpected stops the run, and fails the operation", async () => {
    useAppStore.setState(s => ({
      status: {
        ...s.status,
        updateOperation: () => {
          throw new Error("progress broke")
        }
      }
    }))
    await expect(deleteImagesFromDisk(["a", "b"])).rejects.toThrow("progress broke")
    expect(eraseImage).toHaveBeenCalledTimes(1)
    expect(catalog().images.map(i => i.id)).toEqual(["b", "c"])
    expect(operations()[0]).toMatchObject({ state: "error", error: "progress broke" })
  })
})

describe("rejectedImageIds", () => {
  it("lists the photos flagged as rejects", () => {
    catalog().updateImage("b", { flag: "reject" })
    catalog().updateImage("c", { flag: "pick" })
    expect(rejectedImageIds()).toEqual(["b"])
  })

  it("is empty when nothing is rejected", () => {
    expect(rejectedImageIds()).toEqual([])
  })
})
