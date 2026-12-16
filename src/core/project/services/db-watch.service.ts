/**
 * Remembers the project database as RONA last read or wrote it, so a later look can tell whether something else (another
 * tab, another app, a text editor, the MCP server) wrote it meanwhile (Mcp.mdx, "DB berubah dari luar").
 */
import type { ProjectDB } from "@/core/entities/project-db"
import { withProjectLock } from "@/core/storage/helpers"
import { storage } from "@/core/storage/services"

/** The database's stamp as RONA last saw it, by project id. */
const seen = new Map<string, string>()

/**
 * Notes a version of the database as the one this tab knows.
 * @param projectId - The project id.
 * @param version - Its stamp, taken before the database was read (null: there was none).
 */
export function noteProjectDb(projectId: string, version: string | null): void {
  if (version) seen.set(projectId, version)
  else seen.delete(projectId)
}

/**
 * Notes the database as it is now as the version this tab knows (after writing it).
 * @param projectId - The project id.
 * @param handle - The project folder, or null for browser storage.
 */
export async function stampProjectDb(projectId: string, handle: FileSystemDirectoryHandle | null): Promise<void> {
  noteProjectDb(projectId, await storage.projectDBVersion(projectId, handle))
}

/**
 * Whether the database changed since RONA last read or wrote it.
 * @param projectId - The project id.
 * @param handle - The project folder, or null for browser storage.
 * @returns True when its stamp differs from the noted one (never for a project RONA has not stamped).
 */
export async function projectDbChanged(
  projectId: string,
  handle: FileSystemDirectoryHandle | null
): Promise<boolean> {
  const before = seen.get(projectId)
  if (before === undefined) return false
  const now = await storage.projectDBVersion(projectId, handle)
  return now !== null && now !== before
}

/**
 * Before this tab's version is written over the one on disk: notes that one as known (a version written after it raises
 * the question again) and keeps it as a file, under the project's lock.
 * @param projectId - The project id.
 * @param handle - The project folder, or null for browser storage.
 * @param keep - Keeps a version that is about to lose; false when it could not.
 * @returns True when the disk version may be written over: it is kept, or there is none.
 */
export function keepDiskVersion(
  projectId: string,
  handle: FileSystemDirectoryHandle | null,
  keep: (other: ProjectDB) => Promise<boolean>
): Promise<boolean> {
  return withProjectLock(projectId, async () => {
    await stampProjectDb(projectId, handle)
    const other = await storage.readProjectDB<ProjectDB>(projectId, handle)
    return !other || (await keep(other))
  })
}
