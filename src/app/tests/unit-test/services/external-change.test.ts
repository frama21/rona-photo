/** `.rona-db.json` changed outside RONA (Mcp.mdx): reload quietly when nothing is unsaved, ask when something is. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../test/store-test-utils"
import { useAppStore } from "@/app/stores"

const toast = vi.fn()
await mockModule("@/shared/components/ui", () => ({ toast: (...a: unknown[]) => toast(...a) }))
const openProject = vi.fn(async (..._a: unknown[]) => true)
await mockModule("@/shared/services/catalog/services/project.service", () => ({
  openProject: (...a: unknown[]) => openProject(...a)
}))

/** A project folder whose database file has a modified time the test controls. */
let modified = 100
const folder = {
  getFileHandle: async () => ({ getFile: async () => ({ lastModified: modified }) })
} as unknown as FileSystemDirectoryHandle

const holds: boolean[] = []
let unsaved = false
await mockModule("@/app/stores/persistence", () => ({
  holdAutosave: (v: boolean) => holds.push(v),
  hasUnsavedChanges: () => unsaved,
  persistedProjectChanged: () => false,
  scheduleProjectSave: vi.fn()
}))

import * as ext from "@/shared/services/catalog/services/external-change.service"
import * as watch from "@/shared/services/catalog/services/db-watch.service"
import * as registry from "@/shared/services/catalog/services/project-registry.service"

beforeEach(async () => {
  toast.mockReset()
  openProject.mockClear()
  holds.length = 0
  modified = 100
  unsaved = false
  resetStore(["a", "b"])
  useAppStore.setState(s => {
    s.catalog.projectMode = "directory"
    s.catalog.selectedImageIds = ["b"]
    s.catalog.activeImageId = "b"
    s.ui.view = "develop"
  })
  registry.dirHandles.set("p1", folder)
  await watch.stampProjectDb("p1", folder)
})

describe("checkExternalChange", () => {
  it("does nothing when the file is as RONA left it", async () => {
    expect(await ext.checkExternalChange()).toBe("none")
    expect(openProject).not.toHaveBeenCalled()
  })

  it("reloads in place with a toast when nothing is unsaved, keeping the screen and the selection", async () => {
    modified = 200
    openProject.mockImplementationOnce(async () => {
      useAppStore.getState().catalog.setProject({
        ...useAppStore.getState().catalog,
        id: "p1",
        name: "Test",
        mode: "directory",
        settings: { mode: "directory", previewResolution: 1920, writeSidecars: true },
        createdAt: "x",
        images: useAppStore.getState().catalog.images,
        thumbSigs: {}
      })
      useAppStore.getState().ui.setView("library")
      return true
    })
    expect(await ext.checkExternalChange()).toBe("reloaded")
    expect(openProject).toHaveBeenCalledWith("p1", expect.objectContaining({ inPlace: true }))
    expect(toast).toHaveBeenCalledWith({ type: "info", title: "Project updated outside RONA" })
    const s = useAppStore.getState()
    expect(s.catalog.selectedImageIds).toEqual(["b"])
    expect(s.catalog.activeImageId).toBe("b")
    expect(s.ui.view).toBe("develop")
    expect(s.status.externalDbChange).toBe(false)
  })

  it("with unsaved changes it raises the banner, holds autosave and does not reload", async () => {
    modified = 200
    unsaved = true
    expect(await ext.checkExternalChange()).toBe("conflict")
    expect(openProject).not.toHaveBeenCalled()
    expect(useAppStore.getState().status.externalDbChange).toBe(true)
    expect(holds).toEqual([true])
    expect(toast).not.toHaveBeenCalled()
    // asking again while the banner is up does nothing
    expect(await ext.checkExternalChange()).toBe("none")
  })

  it("Reload takes the other version and releases autosave; Keep mine saves over it", async () => {
    modified = 200
    unsaved = true
    await ext.checkExternalChange()
    await ext.reloadFromDisk()
    expect(openProject).toHaveBeenCalledTimes(1)
    expect(useAppStore.getState().status.externalDbChange).toBe(false)
    expect(holds).toEqual([true, false])

    modified = 300
    unsaved = true
    await ext.checkExternalChange()
    await ext.keepMine()
    expect(openProject).toHaveBeenCalledTimes(1)
    expect(holds).toEqual([true, false, true, false])
    expect(useAppStore.getState().status.externalDbChange).toBe(false)
    expect(await watch.projectDbChanged("p1", folder)).toBe(false) // my version is the known one now
  })

  it("ignores a read-only project, and one whose database has no stamp", async () => {
    modified = 200
    useAppStore.setState(s => {
      s.catalog.readOnly = true
    })
    expect(await ext.checkExternalChange()).toBe("none")
    useAppStore.setState(s => {
      s.catalog.readOnly = false
      s.catalog.projectMode = "opfs"
    })
    expect(await ext.checkExternalChange()).toBe("none")
  })
})
