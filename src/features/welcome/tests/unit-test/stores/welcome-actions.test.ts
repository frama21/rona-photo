import { describe, it, expect, beforeEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"

const catalog = {
  createOpfsProject: vi.fn(async () => undefined),
  openProjectFromDirectory: vi.fn(async () => null as unknown),
  deleteProjectById: vi.fn(async () => undefined),
  renameProjectById: vi.fn(async () => true),
  importFiles: vi.fn(async () => ({ imported: 2, errors: [] as unknown[] })),
  adoptCatalogAfterImport: vi.fn(async () => "unchanged"),
  openProject: vi.fn(async () => true),
  rebuildMissingAssets: vi.fn(async () => 0),
  getRecentProjects: vi.fn(async () => [] as unknown[]),
  attachSidecars: vi.fn((f: unknown[]) => f),
  leaveProject: vi.fn(async () => "free" as "free" | "stopped" | "stay"),
  isImporting: vi.fn(() => false)
}
const scanDirectory = vi.fn(async () => ["a.jpg"] as unknown[])
const toast = vi.fn()
await mockModule("@/shared/services/catalog", () => catalog)
await mockModule("@/shared/services/catalog/services/project-registry.service", () => ({
  getRecentProjects: catalog.getRecentProjects
}))
await mockModule("@/core/storage/helpers/filesystem-api.helpers", () => ({
  scanDirectory,
  fileExtension: (n: string) => n.split(".").pop()?.toLowerCase() ?? "",
  sidecarInfo: () => null
}))
const confirmDialog = vi.fn(async () => true)
const promptDialog = vi.fn(async () => "Wedding" as string | null)
await mockModule("@/shared/components/ui", () => ({ toast, confirmDialog, promptDialog }))

import { useAppStore } from "@/app/stores"
import { useWelcomeStore } from "../../../stores"
import {
  createBrowserProject,
  deleteRecentProject,
  dropPhotosAsProject,
  openFolderProject,
  openRecentProject,
  renameRecentProject
} from "../../../services"

beforeEach(() => {
  vi.clearAllMocks()
  useAppStore.setState(useAppStore.getInitialState(), true)
  useWelcomeStore.setState(useWelcomeStore.getInitialState(), true)
})

describe("Welcome project actions", () => {
  it("Rename project asks for a name and saves it; the same name or a cancel saves nothing; a refused folder says so", async () => {
    const project = { id: "p1", name: "Bookparty", mode: "directory" as const, imageCount: 3, lastOpenedAt: "" }
    await renameRecentProject(project)
    expect(promptDialog).toHaveBeenCalledWith(expect.objectContaining({ defaultValue: "Bookparty" }))
    expect(catalog.renameProjectById).toHaveBeenCalledWith("p1", "Wedding")
    promptDialog.mockResolvedValueOnce("Bookparty")
    await renameRecentProject(project)
    promptDialog.mockResolvedValueOnce(null)
    await renameRecentProject(project)
    expect(catalog.renameProjectById).toHaveBeenCalledTimes(1)
    catalog.renameProjectById.mockResolvedValueOnce(false)
    await renameRecentProject(project)
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error", title: "Could not rename the project" })
    )
  })

  it("New project creates a browser project (blank name → My Photos) and opens Import", async () => {
    await createBrowserProject("  ")
    expect(catalog.createOpfsProject).toHaveBeenCalledWith("My Photos")
    expect(useAppStore.getState().ui.importDialogOpen).toBe(true)
    expect(useWelcomeStore.getState().busy).toBe(false)
  })

  it("1: opening another project during an import asks first: staying opens nothing", async () => {
    catalog.leaveProject.mockResolvedValueOnce("stay")
    await openRecentProject("p2")
    expect(catalog.openProject).not.toHaveBeenCalled()
  })

  it("1: once the import is stopped, the other project opens as soon as the action that ran it ended", async () => {
    let endImport!: () => void
    catalog.openProjectFromDirectory.mockResolvedValueOnce({ kind: "new", projectId: "p1", handle: {} })
    catalog.importFiles.mockReturnValueOnce(
      new Promise(r => (endImport = () => r({ imported: 1, errors: [] }))) as never
    )
    const opening = openFolderProject()
    await waitUntil(() => expect(catalog.importFiles).toHaveBeenCalled())
    catalog.leaveProject.mockImplementationOnce(async () => {
      endImport()
      return "stopped"
    })
    await openRecentProject("p2")
    expect(catalog.openProject).toHaveBeenCalledWith("p2")
    await opening
  })

  it("an action is ignored while another runs", async () => {
    useWelcomeStore.getState().setBusy(true)
    await createBrowserProject("X")
    await openRecentProject("p1")
    expect(catalog.createOpfsProject).not.toHaveBeenCalled()
    expect(catalog.openProject).not.toHaveBeenCalled()
  })

  it("Open folder imports what it finds; a cancelled picker does nothing", async () => {
    useAppStore.setState(s => void (s.catalog.projectId = "p1"))
    await openFolderProject()
    expect(catalog.importFiles).not.toHaveBeenCalled()
    catalog.openProjectFromDirectory.mockResolvedValueOnce({ kind: "new", projectId: "p1", handle: {} })
    await openFolderProject()
    expect(catalog.importFiles).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "success" }))
  })

  it("Open folder with a database restores it and imports only the unknown files", async () => {
    useAppStore.setState(s => void (s.catalog.projectId = "p1"))
    const reconcile = { toImport: ["new.jpg"], restored: 5, edited: 2, relinked: 0, missing: 1 }
    catalog.openProjectFromDirectory.mockResolvedValueOnce({
      kind: "restored",
      projectId: "p1",
      readOnly: false,
      reconcile
    })
    await openFolderProject()
    expect(catalog.importFiles).toHaveBeenCalledWith(["new.jpg"], expect.anything())
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "success" }))
  })

  it("Open folder with an unreadable database opens nothing and imports nothing", async () => {
    catalog.openProjectFromDirectory.mockResolvedValueOnce({ kind: "corrupt" })
    await openFolderProject()
    expect(catalog.importFiles).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "error" }))
  })

  it("a read-only (newer) project is never imported into", async () => {
    catalog.openProjectFromDirectory.mockResolvedValueOnce({ kind: "restored", readOnly: true, reconcile: {} })
    await openFolderProject()
    expect(catalog.importFiles).not.toHaveBeenCalled()
  })

  it("a recent project that cannot open says so and refreshes the list", async () => {
    catalog.openProject.mockResolvedValueOnce(false)
    await openRecentProject("gone")
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "error" }))
    expect(catalog.getRecentProjects).toHaveBeenCalled()
  })

  it("delete asks first, then deletes and refreshes", async () => {
    const project = { id: "p1", name: "Trip", imageCount: 1, lastOpenedAt: "" } as never
    confirmDialog.mockResolvedValueOnce(false)
    await deleteRecentProject(project)
    expect(catalog.deleteProjectById).not.toHaveBeenCalled()
    confirmDialog.mockResolvedValueOnce(true)
    await deleteRecentProject(project)
    expect(catalog.deleteProjectById).toHaveBeenCalledWith("p1")
    expect(catalog.getRecentProjects).toHaveBeenCalled()
  })

  it("one dropped folder opens as a project folder, like Open folder (no copy into browser storage)", async () => {
    const dir = { kind: "directory", name: "Trip" } as unknown as FileSystemDirectoryHandle
    catalog.openProjectFromDirectory.mockResolvedValueOnce({ kind: "new", handle: dir })
    await dropPhotosAsProject([{ isDirectory: true } as unknown as FileSystemEntry], [Promise.resolve(dir)])
    expect(catalog.openProjectFromDirectory).toHaveBeenCalledWith(dir)
    expect(catalog.importFiles).toHaveBeenCalledTimes(1)
    expect(catalog.createOpfsProject).not.toHaveBeenCalled()
  })

  it("a dropped folder with a catalog goes through the restore path", async () => {
    useAppStore.setState(s => void (s.catalog.projectId = "p1"))
    const dir = { kind: "directory", name: "Sorted" } as unknown as FileSystemDirectoryHandle
    const reconcile = { toImport: ["n.jpg"], restored: 1, edited: 0, relinked: 0, missing: 0 }
    catalog.openProjectFromDirectory.mockResolvedValueOnce({
      kind: "restored",
      projectId: "p1",
      handle: dir,
      readOnly: false,
      reconcile
    })
    await dropPhotosAsProject([{} as FileSystemEntry], [Promise.resolve(dir)])
    expect(catalog.importFiles).toHaveBeenCalledWith(["n.jpg"], expect.anything())
    expect(catalog.adoptCatalogAfterImport).toHaveBeenCalledWith(dir)
  })

  it("a dropped file handle (loose files) keeps the browser-storage copy", async () => {
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" })
    const handle = { kind: "file" } as unknown as FileSystemHandle
    await dropPhotosAsProject([file], [Promise.resolve(handle)])
    expect(catalog.openProjectFromDirectory).not.toHaveBeenCalled()
    expect(catalog.createOpfsProject).toHaveBeenCalledWith("My Photos")
  })

  it("without the handle API the drop keeps the browser-storage copy", async () => {
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" })
    await dropPhotosAsProject([file], [Promise.resolve(null)])
    expect(catalog.openProjectFromDirectory).not.toHaveBeenCalled()
    expect(catalog.createOpfsProject).toHaveBeenCalledWith("My Photos")
  })

  it("Open folder with no photos in it says so and imports nothing", async () => {
    catalog.openProjectFromDirectory.mockResolvedValueOnce({ kind: "new", projectId: "p1", handle: {} })
    scanDirectory.mockResolvedValueOnce([])
    await openFolderProject()
    expect(catalog.importFiles).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "info", title: "No photos found in this folder" })
    )
  })

  it("Open folder reports how many files failed, and a failing import as an error", async () => {
    useAppStore.setState(s => void (s.catalog.projectId = "p1"))
    catalog.openProjectFromDirectory.mockResolvedValue({ kind: "new", projectId: "p1", handle: {} })
    catalog.importFiles.mockResolvedValueOnce({ imported: 1, errors: [{}, {}] })
    await openFolderProject()
    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "success", description: expect.stringContaining("2") })
    )
    catalog.importFiles.mockRejectedValueOnce(new Error("disk full"))
    await openFolderProject()
    expect(toast).toHaveBeenLastCalledWith(expect.objectContaining({ type: "error", description: "disk full" }))
    expect(useWelcomeStore.getState().busy).toBe(false)
    catalog.openProjectFromDirectory.mockReset()
    catalog.openProjectFromDirectory.mockResolvedValue(null)
  })

  it("Open folder stops quietly when the project was closed during the import", async () => {
    useAppStore.setState(s => void (s.catalog.projectId = "other"))
    catalog.openProjectFromDirectory.mockResolvedValueOnce({ kind: "new", projectId: "p1", handle: {} })
    await openFolderProject()
    expect(catalog.importFiles).toHaveBeenCalledTimes(1)
    expect(catalog.adoptCatalogAfterImport).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })

  it("a restored folder with nothing new imports nothing, and reports failed files when some fail", async () => {
    useAppStore.setState(s => void (s.catalog.projectId = "p1"))
    const reconcile = { toImport: [] as string[], restored: 3, edited: 0, relinked: 0, missing: 0 }
    catalog.openProjectFromDirectory.mockResolvedValueOnce({
      kind: "restored",
      projectId: "p1",
      readOnly: false,
      reconcile
    })
    await openFolderProject()
    expect(catalog.importFiles).not.toHaveBeenCalled()
    expect(catalog.adoptCatalogAfterImport).not.toHaveBeenCalled()
    expect(catalog.rebuildMissingAssets).toHaveBeenCalled()
    expect(toast).toHaveBeenLastCalledWith(expect.objectContaining({ type: "success", description: undefined }))
    catalog.openProjectFromDirectory.mockResolvedValueOnce({
      kind: "restored",
      projectId: "p1",
      readOnly: false,
      reconcile: { ...reconcile, toImport: ["x.jpg"] }
    })
    catalog.importFiles.mockResolvedValueOnce({ imported: 0, errors: [{}] })
    await openFolderProject()
    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "success", description: expect.stringContaining("1") })
    )
  })

  it("a restored folder closed during the import is left alone", async () => {
    useAppStore.setState(s => void (s.catalog.projectId = "other"))
    const reconcile = { toImport: ["x.jpg"], restored: 3, edited: 0, relinked: 0, missing: 0 }
    catalog.openProjectFromDirectory.mockResolvedValueOnce({
      kind: "restored",
      projectId: "p1",
      readOnly: false,
      reconcile
    })
    await openFolderProject()
    expect(catalog.adoptCatalogAfterImport).not.toHaveBeenCalled()
    expect(catalog.rebuildMissingAssets).not.toHaveBeenCalled()
  })

  it("New project that cannot be created says why", async () => {
    catalog.createOpfsProject.mockRejectedValueOnce(new Error("quota"))
    await createBrowserProject("Trip")
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "error", description: "quota" }))
    expect(useAppStore.getState().ui.importDialogOpen).toBe(false)
    expect(useWelcomeStore.getState().busy).toBe(false)
  })

  it("going back to the project that is still importing returns to the Library without reopening it", async () => {
    useAppStore.setState(s => void (s.catalog.projectId = "p1"))
    catalog.isImporting.mockReturnValueOnce(true)
    await openRecentProject("p1")
    expect(useAppStore.getState().ui.view).toBe("library")
    expect(catalog.openProject).not.toHaveBeenCalled()
  })

  it("a recent project that throws while opening reports the error", async () => {
    catalog.openProject.mockRejectedValueOnce(new Error("locked"))
    await openRecentProject("p2")
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "error", description: "locked" }))
    expect(catalog.rebuildMissingAssets).not.toHaveBeenCalled()
  })

  it("a recent project that opens rebuilds the assets the browser may have lost", async () => {
    await openRecentProject("p2")
    expect(catalog.rebuildMissingAssets).toHaveBeenCalled()
  })

  it("delete confirms success with a toast, and a failing delete reports the error; both refresh the list", async () => {
    const project = { id: "p1", name: "Trip", imageCount: 1, lastOpenedAt: "" } as never
    await deleteRecentProject(project)
    expect(toast).toHaveBeenLastCalledWith(expect.objectContaining({ type: "success" }))
    catalog.deleteProjectById.mockRejectedValueOnce(new Error("busy"))
    catalog.getRecentProjects.mockClear()
    await deleteRecentProject(project)
    expect(toast).toHaveBeenLastCalledWith(expect.objectContaining({ type: "error", description: "busy" }))
    expect(catalog.getRecentProjects).toHaveBeenCalled()
  })

  it("Rename project that throws reports the error", async () => {
    const project = { id: "p1", name: "Bookparty", mode: "directory" as const, imageCount: 3, lastOpenedAt: "" }
    catalog.renameProjectById.mockRejectedValueOnce(new Error("denied"))
    await renameRecentProject(project)
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "error", description: "denied" }))
  })

  it("a drop with no importable photo says so and creates no project", async () => {
    const file = new File(["x"], "notes.txt", { type: "text/plain" })
    await dropPhotosAsProject([file], [])
    expect(catalog.createOpfsProject).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "info", title: "No photos found in what you dropped" })
    )
  })

  it("loose dropped photos are imported into a new browser project and the outcome is reported", async () => {
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" })
    useAppStore.setState(s => void (s.catalog.projectId = "p9"))
    catalog.createOpfsProject.mockResolvedValue("p9" as never)
    catalog.importFiles.mockResolvedValueOnce({ imported: 1, errors: [{}] })
    await dropPhotosAsProject([file])
    expect(catalog.importFiles).toHaveBeenCalledWith([expect.objectContaining({ file })], { projectId: "p9" })
    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "success", description: expect.stringContaining("1") })
    )
    await dropPhotosAsProject([file])
    expect(toast).toHaveBeenLastCalledWith(expect.objectContaining({ type: "success", description: undefined }))
    // closed during the import: no toast
    toast.mockClear()
    useAppStore.setState(s => void (s.catalog.projectId = "other"))
    await dropPhotosAsProject([file])
    expect(toast).not.toHaveBeenCalled()
    // a project that cannot be created
    catalog.createOpfsProject.mockRejectedValueOnce(new Error("quota"))
    await dropPhotosAsProject([file])
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "error", description: "quota" }))
    catalog.createOpfsProject.mockResolvedValue(undefined as never)
  })
})
