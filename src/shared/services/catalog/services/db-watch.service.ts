/**
 * Remembers when RONA last read or wrote a folder project's `.rona-db.json`, so a later look at the file can tell
 * whether something else (another app, a text editor, the MCP server) wrote it meanwhile (Mcp.mdx, "DB berubah dari luar").
 */
import { PROJECT_DB_FOLDER_FILENAME } from "@/app/config/app.config"
import { getFileFromPath } from "@/core/storage/helpers/filesystem-api.helpers"

/** `lastModified` of the database file as RONA last saw it, by project id. */
const seen = new Map<string, number>()

/**
 * Notes the database file's modified time as the one RONA knows (after reading it or writing it).
 * @param projectId - The project id.
 * @param handle - The project folder.
 */
export async function stampProjectDb(projectId: string, handle: FileSystemDirectoryHandle): Promise<void> {
  const file = await getFileFromPath(handle, PROJECT_DB_FOLDER_FILENAME)
  if (file) seen.set(projectId, file.lastModified)
}

/**
 * Whether the database file changed since RONA last read or wrote it.
 * @param projectId - The project id.
 * @param handle - The project folder.
 * @returns True when its modified time differs from the noted one (never for a project RONA has not stamped).
 */
export async function projectDbChanged(projectId: string, handle: FileSystemDirectoryHandle): Promise<boolean> {
  const before = seen.get(projectId)
  if (before === undefined) return false
  const file = await getFileFromPath(handle, PROJECT_DB_FOLDER_FILENAME)
  return file !== null && file.lastModified !== before
}
