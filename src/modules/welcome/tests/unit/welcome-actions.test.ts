import { describe, it, expect, beforeEach, vi } from "vitest"

const catalog = vi.hoisted(() => ({
  createOpfsProject: vi.fn(async () => undefined),
  openProjectFromDirectory: vi.fn(async () => null as unknown),
  deleteProjectById: vi.fn(async () => undefined),
  importFiles: vi.fn(async () => ({ imported: 2, errors: [] as unknown[] })),
  adoptCatalogAfterImport: vi.fn(async () => "unchanged"),
  openProject: vi.fn(async () => true),
  rebuildMissingAssets: vi.fn(async () => 0),
  getRecentProjects: vi.fn(async () => [] as unknown[])
}))
const toast = vi.hoisted(() => vi.fn())
vi.mock("@/shared/services/catalog", () => catalog)
vi.mock("@/core/storage/helpers/filesystem-api.helper", () => ({ scanDirectory: vi.fn(async () => ["a.jpg"]) }))
const confirmDialog = vi.hoisted(() => vi.fn(async () => true))
vi.mock("@/shared/components/ui", () => ({ toast, confirmDialog }))

import { useAppStore } from "@/app/stores"
import { useWelcomeStore } from "../../stores/welcome.store"
import {
  createBrowserProject,
  deleteRecentProject,
  openFolderProject,
  openRecentProject
} from "../../services/welcome-actions.service"

beforeEach(() => {
  vi.clearAllMocks()
  useAppStore.setState(useAppStore.getInitialState(), true)
  useWelcomeStore.setState(useWelcomeStore.getInitialState(), true)
})

describe("Welcome project actions", () => {
  it("New project creates a browser project (blank name → My Photos) and opens Import", async () => {
    await createBrowserProject("  ")
    expect(catalog.createOpfsProject).toHaveBeenCalledWith("My Photos")
    expect(useAppStore.getState().ui.importDialogOpen).toBe(true)
    expect(useWelcomeStore.getState().busy).toBe(false)
  })

  it("an action is ignored while another runs", async () => {
    useWelcomeStore.getState().setBusy(true)
    await createBrowserProject("X")
    await openRecentProject("p1")
    expect(catalog.createOpfsProject).not.toHaveBeenCalled()
    expect(catalog.openProject).not.toHaveBeenCalled()
  })

  it("Open folder imports what it finds; a cancelled picker does nothing", async () => {
    await openFolderProject()
    expect(catalog.importFiles).not.toHaveBeenCalled()
    catalog.openProjectFromDirectory.mockResolvedValueOnce({ kind: "new", handle: {} })
    await openFolderProject()
    expect(catalog.importFiles).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "success" }))
  })

  it("Open folder with a database restores it and imports only the unknown files", async () => {
    const reconcile = { toImport: ["new.jpg"], restored: 5, edited: 2, relinked: 0, missing: 1 }
    catalog.openProjectFromDirectory.mockResolvedValueOnce({ kind: "restored", readOnly: false, reconcile })
    await openFolderProject()
    expect(catalog.importFiles).toHaveBeenCalledWith(["new.jpg"])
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
})
