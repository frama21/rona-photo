/** The recent-project list, and renaming a project that is not open. */
import type { ProjectDB, RecentProject } from "@/core/entities/project-db"
import { withProjectLock } from "@/core/storage/helpers"
import { storage } from "@/core/storage/services"
import { RECENTS_KEY } from "../constants"

/**
 * The recently opened projects, newest first. Storage must be initialised.
 * @returns The recent projects.
 */
export async function readRecents(): Promise<RecentProject[]> {
  return (await storage.kv.get<RecentProject[]>(RECENTS_KEY)) ?? []
}

/**
 * Moves a project to the top of the recent list (at most 10).
 * @param entry - The project's recent entry.
 */
export async function addRecent(entry: RecentProject): Promise<void> {
  const recents = await readRecents()
  const next = [entry, ...recents.filter(r => r.id !== entry.id)].slice(0, 10)
  await storage.kv.set(RECENTS_KEY, next)
}

/**
 * Takes a project out of the recent list.
 * @param projectId - The project id.
 */
export async function removeRecent(projectId: string): Promise<void> {
  const recents = await readRecents()
  await storage.kv.set(
    RECENTS_KEY,
    recents.filter(r => r.id !== projectId)
  )
}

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
  await storage.kv.set(
    RECENTS_KEY,
    recents.map(r => (r.id === projectId ? { ...r, name } : r))
  )
  return true
}
