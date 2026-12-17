/** A project is renamed from Welcome's recent list: the open one through the store, the others in their database. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"

const loadDirectoryHandle = vi.fn<(id: string) => Promise<unknown>>()
const ensureHandlePermission = vi.fn<(handle: unknown, mode: string) => Promise<boolean>>()
const renameStoredProject = vi.fn<(id: string, name: string, handle: unknown) => Promise<boolean>>()
const refreshRecentCount = vi.fn<() => Promise<void>>()
await mockModule("@/core/storage/helpers", async original => ({
  ...original,
  loadDirectoryHandle,
  ensureHandlePermission
}))
await mockModule("@/core/project", async original => ({ ...original, renameStoredProject }))
await mockModule("@/shared/services/catalog/services/project.service", async original => ({
  ...original,
  refreshRecentCount
}))

import { useAppStore } from "@/app/stores"
import { renameProjectById } from "@/shared/services/catalog/services/rename-project.service"

beforeEach(() => {
  loadDirectoryHandle.mockReset().mockResolvedValue(null)
  ensureHandlePermission.mockReset().mockResolvedValue(true)
  renameStoredProject.mockReset().mockResolvedValue(true)
  refreshRecentCount.mockReset().mockResolvedValue(undefined)
  resetStore(["a"])
})

describe("renameProjectById", () => {
  it("ignores a blank name", async () => {
    expect(await renameProjectById("p1", "   ")).toBe(false)
    expect(useAppStore.getState().catalog.projectName).toBe("Test")
    expect(renameStoredProject).not.toHaveBeenCalled()
  })

  it("renames the open project through the store and refreshes the recent list", async () => {
    expect(await renameProjectById("p1", "  Holiday  ")).toBe(true)
    expect(useAppStore.getState().catalog.projectName).toBe("Holiday")
    expect(refreshRecentCount).toHaveBeenCalledTimes(1)
    expect(renameStoredProject).not.toHaveBeenCalled()
  })

  it("writes the name into the stored database of a project that is not open", async () => {
    expect(await renameProjectById("other", " Trip ")).toBe(true)
    expect(renameStoredProject).toHaveBeenCalledWith("other", "Trip", null)
    expect(useAppStore.getState().catalog.projectName).toBe("Test")
  })

  it("asks for write access to a folder project's folder first and hands the folder over", async () => {
    const folder = { name: "shoot" }
    loadDirectoryHandle.mockResolvedValue(folder)
    expect(await renameProjectById("other", "Trip")).toBe(true)
    expect(ensureHandlePermission).toHaveBeenCalledWith(folder, "readwrite")
    expect(renameStoredProject).toHaveBeenCalledWith("other", "Trip", folder)
  })

  it("gives up when the folder's permission is refused", async () => {
    loadDirectoryHandle.mockResolvedValue({ name: "shoot" })
    ensureHandlePermission.mockResolvedValue(false)
    expect(await renameProjectById("other", "Trip")).toBe(false)
    expect(renameStoredProject).not.toHaveBeenCalled()
  })

  it("reports a database that could not be reached", async () => {
    renameStoredProject.mockResolvedValue(false)
    expect(await renameProjectById("other", "Trip")).toBe(false)
  })
})
