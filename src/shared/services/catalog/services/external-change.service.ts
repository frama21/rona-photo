/**
 * The project database changed outside this tab (Mcp.mdx, "DB berubah dari luar"): with nothing unsaved the project
 * reloads in place and a toast says so; with unsaved changes a banner asks, and nothing is saved until the user chooses.
 * Whichever version loses is kept as a file first.
 */
import { useAppStore } from "@/app/stores"
import {
  holdAutosave,
  hasUnsavedChanges,
  persistedProjectChanged,
  scheduleProjectSave
} from "@/app/stores/persistence"
import { withProjectLock } from "@/core/storage/helpers"
import { storage } from "@/core/storage/services"
import { buildProjectDB, type ProjectDB } from "@/shared/entities/project-db"
import { toast } from "@/shared/components/ui"
import { emit } from "@/shared/events"
import { t } from "@/shared/i18n"
import { keepLosingVersion } from "./keep-version.service"
import { openProject } from "./project.service"
import { dirHandles } from "./project-registry.service"
import { projectDbChanged, stampProjectDb } from "./db-watch.service"

/**
 * The open project's folder, when it has one.
 * @returns The folder, or null for browser storage.
 */
function openFolder(): FileSystemDirectoryHandle | null {
  const { projectId, projectMode } = useAppStore.getState().catalog
  return (projectId && projectMode === "directory" && dirHandles.get(projectId)) || null
}

/** Raises the banner; nothing is saved until the user chooses. */
function askWhichVersion(): void {
  holdAutosave(true)
  useAppStore.getState().status.setExternalDbChange(true)
}

/**
 * Loads the project again from disk without leaving the screen: selection, filter and the open photo stay when
 * they still exist.
 * @param projectId - The open project.
 * @param wanted - Asked right before the store changes: false leaves everything as it is.
 * @returns True when it reloaded.
 */
async function reloadInPlace(projectId: string, wanted: () => boolean): Promise<boolean> {
  let keep = useAppStore.getState()
  const loaded = await openProject(projectId, {
    inPlace: true,
    wanted: () => {
      keep = useAppStore.getState()
      return keep.catalog.projectId === projectId && wanted()
    }
  })
  const next = useAppStore.getState().catalog
  if (!loaded || next.projectId !== projectId) return false
  const { selectedImageIds, activeImageId, filter } = keep.catalog
  const { view } = keep.ui
  const ids = new Set(next.images.map(i => i.id))
  useAppStore.setState(s => {
    s.catalog.selectedImageIds = selectedImageIds.filter(id => ids.has(id))
    if (activeImageId && ids.has(activeImageId)) s.catalog.activeImageId = activeImageId
    s.catalog.filter = filter
    s.ui.view = view
  })
  emit("images-changed", { ids: [...ids] })
  return true
}

/**
 * Looks at the project database once the window is visible again.
 * @returns `reloaded` (silently, with a toast), `conflict` (the banner is shown), or `none`.
 */
export async function checkExternalChange(): Promise<"none" | "reloaded" | "conflict"> {
  const { catalog, status } = useAppStore.getState()
  const { projectId } = catalog
  const handle = openFolder()
  if (!projectId || catalog.readOnly || (catalog.projectMode === "directory" && !handle)) return "none"
  if (status.externalDbChange || !(await projectDbChanged(projectId, handle))) return "none"
  if (!hasUnsavedChanges() && (await reloadInPlace(projectId, () => !hasUnsavedChanges()))) {
    toast({ type: "info", title: t("project.updated-outside-toast", { app: "RONA" }) })
    return "reloaded"
  }
  // An edit made while the other version was loading counts too; closing the project meanwhile ends the matter.
  if (useAppStore.getState().catalog.projectId !== projectId || !hasUnsavedChanges()) return "none"
  askWhichVersion()
  return "conflict"
}

/** Ends the question: the banner goes, saving resumes. */
function answered(): void {
  holdAutosave(false)
  useAppStore.getState().status.setExternalDbChange(false)
}

/** Banner "Reload": takes the other version; what is unsaved here goes into a file first. */
export async function reloadFromDisk(): Promise<void> {
  const projectId = useAppStore.getState().catalog.projectId
  const handle = openFolder()
  const at = new Date()
  let kept = useAppStore.getState()
  for (let reloaded = false; projectId && !reloaded;) {
    kept = useAppStore.getState()
    const mine = buildProjectDB(kept.catalog, at.toISOString())
    if (mine?.id !== projectId || !(await keepLosingVersion(mine, handle, at))) return
    /**
     * Whether nothing was edited since the copy was made.
     * @returns False when the copy is outdated and must be made again.
     */
    const current = () => !persistedProjectChanged(useAppStore.getState(), kept)
    reloaded = await reloadInPlace(projectId, current)
    if (!reloaded && current()) return // the other version cannot be read: the question stays
  }
  answered()
  useAppStore.getState().status.setDbSaveStatus("idle")
}

/** Banner "Keep mine": saves this version over the other one, which goes into a file first. */
export async function keepMine(): Promise<void> {
  const { projectId } = useAppStore.getState().catalog
  const handle = openFolder()
  if (!projectId) return
  const kept = await withProjectLock(projectId, async () => {
    await stampProjectDb(projectId, handle) // a version written after this one raises the question again
    const other = await storage.readProjectDB<ProjectDB>(projectId, handle)
    return !other || (await keepLosingVersion(other, handle))
  })
  if (!kept || useAppStore.getState().catalog.projectId !== projectId) return
  answered()
  scheduleProjectSave(true)
}
