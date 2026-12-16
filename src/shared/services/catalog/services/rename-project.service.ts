/** Renames a project from Welcome's recent list, where it is not open (the open one is renamed in the store). */
import { ensureHandlePermission, loadDirectoryHandle, withProjectLock } from "@/core/storage/helpers"
import { storage } from "@/core/storage/services"
import type { ProjectDB, RecentProject } from "@/shared/entities/project-db"
import { useAppStore } from "@/app/stores"
import { RECENTS_KEY } from "@/shared/services/catalog/constants"
import { refreshRecentCount } from "./project.service"

/**
 * Writes the new name into the project's database (its folder's `.rona-db.json`, or browser storage) and the recent
 * list, so the next open keeps it. The open project goes through the store, whose save writes the database.
 * @param projectId - The project id.
 * @param name - The new name (trimmed; blank is ignored).
 * @returns False when the database could not be reached (folder access refused, or nothing stored).
 */
export async function renameProjectById(projectId: string, name: string): Promise<boolean> {
  const next = name.trim()
  if (!next) return false
  const { catalog } = useAppStore.getState()
  if (catalog.projectId === projectId) {
    catalog.renameProject(next)
    await refreshRecentCount()
    return true
  }
  // A folder project keeps its database in the folder: write access is asked for here, inside the user's action.
  const handle = await loadDirectoryHandle(projectId)
  if (handle && !(await ensureHandlePermission(handle, "readwrite"))) return false
  const renamed = await withProjectLock(projectId, async () => {
    const db = await storage.readProjectDB<ProjectDB>(projectId, handle)
    if (!db || db.imagesMissing) return false // writing a damaged database back would make the loss permanent
    await storage.writeProjectDB(projectId, { ...db, name: next }, handle)
    return true
  })
  if (!renamed) return false
  const recents = (await storage.kv.get<RecentProject[]>(RECENTS_KEY)) ?? []
  await storage.kv.set(
    RECENTS_KEY,
    recents.map(r => (r.id === projectId ? { ...r, name: next } : r))
  )
  return true
}
