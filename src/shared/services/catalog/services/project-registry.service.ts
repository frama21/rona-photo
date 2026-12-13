/**
 * What the app needs of a project before any catalog code loads: the recent list and the open folder handles.
 * Kept apart from project.service so Welcome and the boot code do not pull the import pipeline.
 */
import { storage, initStorage } from "@/core/storage/services/storage.service"
import type { RecentProject } from "@/shared/entities/project-db"
import { RECENTS_KEY } from "@/shared/services/catalog/constants/project.constants"

/** Directory handles for open directory-mode projects (module state, not serializable). */
export const dirHandles = new Map<string, FileSystemDirectoryHandle>()

/**
 * The folder handle of an open directory-mode project.
 * @param projectId - The project id.
 * @returns The handle, or null.
 */
export function getProjectDirHandle(projectId: string): FileSystemDirectoryHandle | null {
  return dirHandles.get(projectId) ?? null
}

/**
 * The recently opened projects, newest first.
 * @returns The recent projects.
 */
export async function getRecentProjects(): Promise<RecentProject[]> {
  await initStorage()
  return (await storage.kv.get<RecentProject[]>(RECENTS_KEY)) ?? []
}
