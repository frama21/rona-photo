import { useAppStore } from "@/app/stores"
import {
  attachSidecars,
  createOpfsProject,
  deleteProjectById,
  adoptCatalogAfterImport,
  importFiles,
  openProject,
  openProjectFromDirectory,
  rebuildMissingAssets
} from "@/shared/services/catalog"
import { fileExtension, scanDirectory } from "@/core/storage/helpers/filesystem-api.helper"
import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"
import { IMPORTABLE_EXTENSIONS } from "@/app/config/app.config"
import { collectDropped } from "@/shared/services/dropped-files.service"
import { requestPersistentStorage } from "@/core/storage/services/storage.service"
import type { OpenFolderOutcome } from "@/shared/services/catalog"
import type { RecentProject } from "@/shared/entities/project-db"
import { confirmDialog, toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"
import { useWelcomeStore } from "../stores/welcome.store"

/**
 * Runs a project action unless one is already running, flagging Welcome busy meanwhile.
 * @param action - The action.
 * @returns When done.
 */
async function whileBusy(action: () => Promise<void>): Promise<void> {
  const { busy, setBusy } = useWelcomeStore.getState()
  if (busy) return
  setBusy(true)
  try {
    await action()
  } finally {
    setBusy(false)
  }
}

/**
 * Opens a picked folder as a project. A `.rona-db.json` already in it is restored and reconciled with the files
 * (only files no record knows are imported); a folder without one becomes a new project holding everything found.
 * @returns When done.
 */
export function openFolderProject(): Promise<void> {
  return whileBusy(async () => {
    try {
      const outcome = await openProjectFromDirectory()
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
      const summary = await importFiles(files)
      // The folder may already have a catalog (NATA's sort folders): its collections now find their photos.
      await adoptCatalogAfterImport(outcome.handle)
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
  })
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
  const summary = toImport.length > 0 ? await importFiles(toImport) : { imported: 0, errors: [] as unknown[] }
  if (toImport.length > 0) await adoptCatalogAfterImport(outcome.handle) // members in the new files join their collections
  // The database came with the folder, but thumbnails and previews live in this browser: make the ones it lacks.
  void rebuildMissingAssets()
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
      await createOpfsProject(name.trim() || "My Photos")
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
export function openRecentProject(id: string): Promise<void> {
  return whileBusy(async () => {
    try {
      const ok = await openProject(id)
      if (ok) void rebuildMissingAssets() // e.g. the browser's storage was cleared since this project was last open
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
    await deleteProjectById(project.id)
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
 * Photos dropped on Welcome: a new browser-storage project ("My Photos") is created for them and they are imported into
 * it; the import's progress shows in the status bar of the Library it opens.
 * @param entries - The dropped entries, read synchronously from the drop event (they go stale after an await).
 * @returns When the import has finished.
 */
export function dropPhotosAsProject(entries: Array<FileSystemEntry | File>): Promise<void> {
  void requestPersistentStorage() // still inside the drop gesture, as for "New project"
  return whileBusy(async () => {
    try {
      const collected: ScannedFile[] = []
      await collectDropped(entries, true, collected)
      const files = attachSidecars(collected).filter(f => IMPORTABLE_EXTENSIONS.has(fileExtension(f.file.name)))
      if (files.length === 0) {
        toast({ type: "info", title: t("welcome.welcome-page.no-photos-in-drop") })
        return
      }
      await createOpfsProject("My Photos")
      const summary = await importFiles(files)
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
