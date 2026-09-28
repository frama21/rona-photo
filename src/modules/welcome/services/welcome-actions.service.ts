import { useAppStore } from "@/app/stores"
import {
  createOpfsProject,
  createProjectFromDirectory,
  deleteProjectById,
  importFiles,
  openProject
} from "@/shared/services/catalog"
import { scanDirectory } from "@/core/storage/helpers/filesystem-api.helper"
import { requestPersistentStorage } from "@/core/storage/services/storage.service"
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
 * Creates a project bound to a picked folder and imports its photos.
 * @returns When done.
 */
export function openFolderProject(): Promise<void> {
  return whileBusy(async () => {
    try {
      const result = await createProjectFromDirectory()
      if (!result) return // cancelled
      const files = await scanDirectory(result.handle, true)
      if (files.length === 0) {
        toast({ type: "info", title: t("welcome.welcome-page.no-photos-found-in") })
        return
      }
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
      toast({
        type: "error",
        title: t("welcome.welcome-page.could-not-open-project"),
        description: errorMessage(err)
      })
    }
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
