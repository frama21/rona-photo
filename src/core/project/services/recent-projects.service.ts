/**
 * The recent-project list. It takes the key-value store alone: Welcome reads it, and the storage facade would drag the
 * project database and the edit journal into the startup download.
 */
import type { RecentProject } from "@/core/entities/project-db"
import { idbKV } from "@/core/storage/services"
import { RECENTS_KEY } from "../constants"

/**
 * The recently opened projects, newest first.
 * @returns The recent projects.
 */
export async function readRecents(): Promise<RecentProject[]> {
  return (await idbKV.get<RecentProject[]>(RECENTS_KEY)) ?? []
}

/**
 * Moves a project to the top of the recent list (at most 10).
 * @param entry - The project's recent entry.
 */
export async function addRecent(entry: RecentProject): Promise<void> {
  const recents = await readRecents()
  const next = [entry, ...recents.filter(r => r.id !== entry.id)].slice(0, 10)
  await idbKV.set(RECENTS_KEY, next)
}

/**
 * Takes a project out of the recent list.
 * @param projectId - The project id.
 */
export async function removeRecent(projectId: string): Promise<void> {
  const recents = await readRecents()
  await idbKV.set(
    RECENTS_KEY,
    recents.filter(r => r.id !== projectId)
  )
}
