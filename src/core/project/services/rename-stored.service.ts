/** Renaming a project that is not open. */
import type { ProjectDB } from "@/core/entities/project-db"
import { withProjectLock } from "@/core/storage/helpers"
import { idbKV, storage } from "@/core/storage/services"
import { RECENTS_KEY } from "../constants"
import { readRecents } from "./recent-projects.service"

/**
 * Writes a new name into a project that is not open (its folder's database, or browser storage) and the recent list.
 * @param projectId - The project id.
 * @param name - The new name.
 * @param handle - The project folder with write access, or null for browser storage.
 * @returns False when nothing is stored, or photos could not be read (writing it back would make the loss permanent).
 */
export async function renameStoredProject(
  projectId: string,
  name: string,
  handle: FileSystemDirectoryHandle | null
): Promise<boolean> {
  const renamed = await withProjectLock(projectId, async () => {
    const db = await storage.readProjectDB<ProjectDB>(projectId, handle)
    if (!db || db.imagesMissing) return false // writing a damaged database back would make the loss permanent
    await storage.writeProjectDB(projectId, { ...db, name }, handle)
    return true
  })
  if (!renamed) return false
  const recents = await readRecents()
  await idbKV.set(
    RECENTS_KEY,
    recents.map(r => (r.id === projectId ? { ...r, name } : r))
  )
  return true
}
