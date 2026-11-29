/**
 * The folder's `.rona-db.json` changed outside RONA (Mcp.mdx, "DB berubah dari luar"): with nothing unsaved the project
 * reloads in place and a toast says so; with unsaved changes a banner asks, and nothing is saved until the user chooses.
 */
import { useAppStore } from "@/app/stores"
import { holdAutosave, scheduleProjectSave } from "@/app/stores/persistence"
import { toast } from "@/shared/components/ui"
import { emit } from "@/shared/events"
import { t } from "@/shared/i18n"
import { openProject } from "./project.service"
import { dirHandles } from "./project-registry.service"
import { projectDbChanged, stampProjectDb } from "./db-watch.service"

/**
 * Whether a save has not landed (a write is waiting or failed): local changes the other version would overwrite.
 * @returns True when RONA holds unsaved changes.
 */
function hasPendingChanges(): boolean {
  const saving = useAppStore.getState().status.dbSaveStatus
  return saving === "saving" || saving === "error"
}

/**
 * Loads the project again from its folder without leaving the screen: selection, filter and the open photo stay when
 * they still exist.
 * @param projectId - The open project.
 * @returns True when it reloaded.
 */
async function reloadInPlace(projectId: string): Promise<boolean> {
  const { catalog, ui } = useAppStore.getState()
  const keep = {
    selected: catalog.selectedImageIds,
    active: catalog.activeImageId,
    filter: catalog.filter,
    view: ui.view
  }
  if (!(await openProject(projectId, { inPlace: true }))) return false
  const next = useAppStore.getState().catalog
  const ids = new Set(next.images.map(i => i.id))
  useAppStore.setState(s => {
    s.catalog.selectedImageIds = keep.selected.filter(id => ids.has(id))
    if (keep.active && ids.has(keep.active)) s.catalog.activeImageId = keep.active
    s.catalog.filter = keep.filter
    s.ui.view = keep.view
  })
  emit("images-changed", { ids: [...ids] })
  return true
}

/**
 * Looks at the folder database once the window is visible again.
 * @returns `reloaded` (silently, with a toast), `conflict` (the banner is shown), or `none`.
 */
export async function checkExternalChange(): Promise<"none" | "reloaded" | "conflict"> {
  const { catalog, status } = useAppStore.getState()
  const handle = catalog.projectId ? dirHandles.get(catalog.projectId) : undefined
  if (!catalog.projectId || !handle || catalog.projectMode !== "directory" || catalog.readOnly) return "none"
  if (status.externalDbChange) return "none"
  if (!(await projectDbChanged(catalog.projectId, handle))) return "none"
  if (hasPendingChanges()) {
    holdAutosave(true)
    useAppStore.getState().status.setExternalDbChange(true)
    return "conflict"
  }
  if (!(await reloadInPlace(catalog.projectId))) return "none"
  toast({ type: "info", title: t("project.updated-outside-toast", { app: "RONA" }) })
  return "reloaded"
}

/** Banner "Reload": takes the other version, dropping what is unsaved here. */
export async function reloadFromDisk(): Promise<void> {
  const id = useAppStore.getState().catalog.projectId
  if (id && (await reloadInPlace(id))) useAppStore.getState().status.setDbSaveStatus("idle")
  holdAutosave(false)
  useAppStore.getState().status.setExternalDbChange(false)
}

/** Banner "Keep mine": saves this version over the other one. */
export async function keepMine(): Promise<void> {
  const { projectId } = useAppStore.getState().catalog
  const handle = projectId ? dirHandles.get(projectId) : undefined
  if (projectId && handle) await stampProjectDb(projectId, handle)
  holdAutosave(false)
  useAppStore.getState().status.setExternalDbChange(false)
  scheduleProjectSave(true)
}
