/** Leaving a project during an import, opening a project with the files it gained, and the recent list. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../test/store-test-utils"

const importing = { value: false }
const stopImport = vi.fn()
const importFiles = vi.fn<(files: unknown[], o: { projectId: string }) => Promise<unknown>>(async () => ({}))
await mockModule("@/shared/services/catalog/services/import-images.service", () => ({
  isImporting: () => importing.value,
  stopImport,
  importFiles
}))
const confirmDialog = vi.fn<(o: Record<string, unknown>) => Promise<boolean>>(async () => true)
await mockModule("@/shared/components/ui", () => ({ confirmDialog }))
const openProject = vi.fn<(id: string) => Promise<boolean>>(async () => true)
const takeNewFiles = vi.fn<(id: string) => unknown[]>(() => [])
await mockModule("@/shared/services/catalog/services/project.service", () => ({ openProject, takeNewFiles }))
const adoptCatalogAfterImport = vi.fn(async () => "unchanged")
await mockModule("@/shared/services/catalog/services/catalog-sync.service", () => ({ adoptCatalogAfterImport }))
const readRecents = vi.fn(async () => [{ id: "p1", name: "Trip" }])
await mockModule("@/core/project", () => ({ readRecents }))

import { dirHandles, getRecentProjects } from "@/shared/services/catalog/services/project-registry.service"
import { leaveProject } from "@/shared/services/catalog/services/leave-project.service"
import { openProjectWithNewFiles } from "@/shared/services/catalog/services/open-project.service"

beforeEach(() => {
  vi.clearAllMocks()
  importing.value = false
  dirHandles.clear()
  resetStore(["a"])
})

describe("leaveProject", () => {
  it("lets go at once when no import is running", async () => {
    expect(await leaveProject()).toBe("free")
    expect(confirmDialog).not.toHaveBeenCalled()
    expect(stopImport).not.toHaveBeenCalled()
  })

  it("asks first when an import is running, and stops it only if the user agrees", async () => {
    importing.value = true
    confirmDialog.mockResolvedValueOnce(false)
    expect(await leaveProject()).toBe("stay")
    expect(stopImport).not.toHaveBeenCalled()
    expect(confirmDialog).toHaveBeenCalledWith(expect.objectContaining({ destructive: true }))
    expect(String(confirmDialog.mock.calls[0][0].description)).toContain("Test") // names the open project
    expect(await leaveProject()).toBe("stopped")
    expect(stopImport).toHaveBeenCalledTimes(1)
  })
})

describe("openProjectWithNewFiles", () => {
  it("opens nothing more when the project cannot be opened", async () => {
    openProject.mockResolvedValueOnce(false)
    expect(await openProjectWithNewFiles("p1")).toBe(false)
    expect(takeNewFiles).not.toHaveBeenCalled()
  })

  it("imports the files its folder gained since, then joins them to their collections", async () => {
    const handle = { name: "Photos" } as FileSystemDirectoryHandle
    dirHandles.set("p1", handle)
    takeNewFiles.mockReturnValueOnce(["n.jpg"])
    expect(await openProjectWithNewFiles("p1")).toBe(true)
    expect(importFiles).toHaveBeenCalledWith(["n.jpg"], { projectId: "p1" })
    expect(adoptCatalogAfterImport).toHaveBeenCalledWith(handle)
  })

  it("imports nothing when there are no new files or no folder handle (a browser-storage project)", async () => {
    dirHandles.set("p1", {} as FileSystemDirectoryHandle)
    expect(await openProjectWithNewFiles("p1")).toBe(true)
    takeNewFiles.mockReturnValueOnce(["n.jpg"])
    expect(await openProjectWithNewFiles("p2")).toBe(true) // p2 has no handle
    expect(importFiles).not.toHaveBeenCalled()
    expect(adoptCatalogAfterImport).not.toHaveBeenCalled()
  })
})

describe("getRecentProjects", () => {
  it("reads the recent list from the project store", async () => {
    expect(await getRecentProjects()).toEqual([{ id: "p1", name: "Trip" } as never])
    expect(readRecents).toHaveBeenCalledTimes(1)
  })
})
