import { useAppStore } from "@/app/stores"
import { fileExtension, scanDirectory } from "@/core/storage/helpers"
import type { ScannedFile } from "@/core/storage/types"
import { IMPORTABLE_EXTENSIONS } from "@/app/config"
import { collectDropped } from "@/shared/services"
import { requestPersistentStorage } from "@/core/storage/services"
import type { OpenFolderOutcome } from "@/shared/services/catalog"
import type { RecentProject } from "@/shared/entities/project-db"
import { confirmDialog, promptDialog, toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers"
import { useWelcomeStore } from "../stores"

/**
 * The catalog code loads on the first action, not with Welcome (it is warmed while Welcome is idle).
 * @returns The catalog module.
 */
const catalog = () => import("@/shared/services/catalog")

/** The running project action. */
let current: Promise<void> = Promise.resolve()

/**
 * Runs a project action unless one is already running, flagging Welcome busy meanwhile. An import into the open project
 * is stopped first, if the user agrees.
 * @param action - The action.
 * @returns When done.
 */
async function whileBusy(action: () => Promise<void>): Promise<void> {
  const left = await (await catalog()).leaveProject()
  if (left === "stay") return
  if (left === "stopped") await current // the action that was importing ends now
  const { busy, setBusy } = useWelcomeStore.getState()
  if (busy) return
  setBusy(true)
  current = action().finally(() => setBusy(false))
  await current
}

/**
 * Opens a picked folder as a project. A `.rona-db.json` already in it is restored and reconciled with the files
 * (only files no record knows are imported); a folder without one becomes a new project holding everything found.
 * @returns When done.
 */
export function openFolderProject(): Promise<void> {
  return whileBusy(() => openFolderOutcome())
}

/**
 * Opens a folder as a project and reports the result: the picked one, or a dropped folder handle.
 * @param dropped - A folder handle from a drop; without it the folder picker opens.
 * @returns When done.
 */
async function openFolderOutcome(dropped?: FileSystemDirectoryHandle): Promise<void> {
  try {
    const outcome = await (await catalog()).openProjectFromDirectory(dropped)
    if (!outcome) return // cancelled
    if (outcome.kind === "corrupt") {
      toast({
        type: "error",
        title: t("welcome.welcome-page.project-unreadable"),
        description: t("welcome.welcome-page.project-unreadable-hint")
      })
      return
    }
    if (outcome.kind === "restored") {
      await finishRestore(outcome)
      return
    }
    const files = await scanDirectory(outcome.handle, true)
    if (files.length === 0) {
      toast({ type: "info", title: t("welcome.welcome-page.no-photos-found-in") })
      return
    }
    const summary = await (await catalog()).importFiles(files, { projectId: outcome.projectId })
    if (useAppStore.getState().catalog.projectId !== outcome.projectId) return // closed during the import
    // The folder may already have a catalog (NATA's sort folders): its collections now find their photos.
    await (await catalog()).adoptCatalogAfterImport(outcome.handle)
    toast({
      type: "success",
      title: t("welcome.welcome-page.imported-photos", { count: summary.imported }),
      description:
        summary.errors.length > 0
          ? t("welcome.welcome-page.files-failed", { count: summary.errors.length })
          : undefined
    })
  } catch (err) {
    toast({
      type: "error",
      title: t("welcome.welcome-page.could-not-open-project"),
      description: errorMessage(err)
    })
  }
}

/**
 * Imports the files a restored project does not know yet and reports what was restored, added and missing.
 * @param outcome - The restored-project outcome of the folder open.
 * @returns When done.
 */
async function finishRestore(outcome: Extract<OpenFolderOutcome, { kind: "restored" }>): Promise<void> {
  if (outcome.readOnly) {
    toast({ type: "info", title: t("welcome.welcome-page.project-read-only") })
    return
  }
  const { toImport, restored, edited, missing } = outcome.reconcile
  const summary =
    toImport.length > 0
      ? await (await catalog()).importFiles(toImport, { projectId: outcome.projectId })
      : { imported: 0, errors: [] as unknown[] }
  if (useAppStore.getState().catalog.projectId !== outcome.projectId) return // closed during the import
  if (toImport.length > 0) await (await catalog()).adoptCatalogAfterImport(outcome.handle) // members in the new files join their collections
  // The database came with the folder, but thumbnails and previews live in this browser: make the ones it lacks.
  void (await catalog()).rebuildMissingAssets()
  toast({
    type: "success",
    title: t("welcome.welcome-page.restored-summary", { restored, edited, added: summary.imported, missing }),
    description:
      summary.errors.length > 0
        ? t("welcome.welcome-page.files-failed", { count: summary.errors.length })
        : undefined
  })
}

/**
 * Creates a browser-storage project and opens the import dialog.
 * @param name - The project name ("My Photos" when blank).
 * @returns When done.
 */
export function createBrowserProject(name: string): Promise<void> {
  // Asked first, while this click still counts as a user gesture: a browser-storage project lives only in the
  // browser, so ask it not to evict the data (best effort; Chrome decides silently, Firefox may prompt). The user
  // removes a project themselves from Recent projects.
  void requestPersistentStorage()
  return whileBusy(async () => {
    try {
      await (await catalog()).createOpfsProject(name.trim() || "My Photos")
      useAppStore.getState().ui.openModal("import")
    } catch (err) {
      toast({
        type: "error",
        title: t("common.could-not-create"),
        description: errorMessage(err)
      })
    }
  })
}

/**
 * Opens a recent project.
 * @param id - The project id.
 * @returns When done.
 */
export async function openRecentProject(id: string): Promise<void> {
  // Back from Welcome to the project that is still open: its import goes on.
  if (useAppStore.getState().catalog.projectId === id && (await catalog()).isImporting())
    return useAppStore.getState().ui.setView("library")
  return whileBusy(async () => {
    try {
      const ok = await (await catalog()).openProject(id)
      if (ok) void (await catalog()).rebuildMissingAssets() // e.g. the browser's storage was cleared since this project was last open
      if (!ok) {
        toast({ type: "error", title: t("welcome.welcome-page.project-could-not-be") })
        useWelcomeStore.getState().refreshRecents()
      }
    } catch (err) {
      toast({
        type: "error",
        title: t("welcome.welcome-page.failed-to-open-project"),
        description: errorMessage(err)
      })
    }
  })
}

/**
 * Deletes a recent project after a confirmation.
 * @param project - The project.
 */
export async function deleteRecentProject(project: RecentProject): Promise<void> {
  const ok = await confirmDialog({
    title: t("welcome.welcome-page.confirm-delete", { name: project.name }),
    confirmLabel: t("common.delete"),
    destructive: true
  })
  if (!ok) return
  try {
    await (await catalog()).deleteProjectById(project.id)
    toast({ type: "success", title: t("welcome.welcome-page.deleted-project", { name: project.name }) })
  } catch (err) {
    toast({
      type: "error",
      title: t("welcome.welcome-page.failed-to-delete-project"),
      description: errorMessage(err)
    })
  }
  useWelcomeStore.getState().refreshRecents()
}

/**
 * Asks for a new name for a recent project and saves it into the project (its database and the recent list).
 * @param project - The recent project.
 * @returns When done.
 */
export async function renameRecentProject(project: RecentProject): Promise<void> {
  const name = await promptDialog({
    title: t("welcome.welcome-page.rename-project"),
    label: t("welcome.welcome-page.project-name"),
    defaultValue: project.name,
    confirmLabel: t("welcome.welcome-page.rename")
  })
  if (!name || name === project.name) return
  try {
    if (!(await (await catalog()).renameProjectById(project.id, name)))
      toast({
        type: "error",
        title: t("welcome.welcome-page.failed-to-rename-project"),
        description: t("welcome.welcome-page.rename-needs-folder")
      })
  } catch (err) {
    toast({
      type: "error",
      title: t("welcome.welcome-page.failed-to-rename-project"),
      description: errorMessage(err)
    })
  }
  useWelcomeStore.getState().refreshRecents()
}

/**
 * Items dropped on Welcome. One folder opens as a project folder (like Open folder); anything else: a new browser-storage project ("My Photos") is created for them and they are imported into
 * it; the import's progress shows in the status bar of the Library it opens.
 * @param entries - The dropped entries, read synchronously from the drop event (they go stale after an await).
 * @param handles - The dropped items' handle promises, collected synchronously in the same event.
 * @returns When the import has finished.
 */
export function dropPhotosAsProject(
  entries: Array<FileSystemEntry | File>,
  handles: Array<Promise<FileSystemHandle | null>> = []
): Promise<void> {
  void requestPersistentStorage() // still inside the drop gesture, as for "New project"
  return whileBusy(async () => {
    // One dropped folder is a project folder, exactly like "Open folder" (catalog read, NATA subfolders included).
    // Loose files, several items, or a browser without drop handles keep the copy into a browser-storage project.
    const only = handles.length === 1 && entries.length === 1 ? await handles[0] : null
    if (only?.kind === "directory") {
      await openFolderOutcome(only as FileSystemDirectoryHandle)
      return
    }
    try {
      const collected: ScannedFile[] = []
      await collectDropped(entries, true, collected)
      const files = (await catalog())
        .attachSidecars(collected)
        .filter(f => IMPORTABLE_EXTENSIONS.has(fileExtension(f.file.name)))
      if (files.length === 0) {
        toast({ type: "info", title: t("welcome.welcome-page.no-photos-in-drop") })
        return
      }
      const projectId = await (await catalog()).createOpfsProject("My Photos")
      const summary = await (await catalog()).importFiles(files, { projectId })
      if (useAppStore.getState().catalog.projectId !== projectId) return // closed during the import
      toast({
        type: "success",
        title: t("welcome.welcome-page.imported-photos", { count: summary.imported }),
        description:
          summary.errors.length > 0
            ? t("welcome.welcome-page.files-failed", { count: summary.errors.length })
            : undefined
      })
    } catch (err) {
      toast({ type: "error", title: t("common.could-not-create"), description: errorMessage(err) })
    }
  })
}
