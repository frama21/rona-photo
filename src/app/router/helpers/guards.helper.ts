/**
 * Deep-link restore at boot (ADR-0020): a refresh on `/p/:projectId/…` reopens the same project, and photo, instead of
 * returning to Welcome. OPFS projects restore silently. A folder project whose permission lapsed waits for a click
 * (`requestPermission()` needs a user gesture), and an unknown project goes back to Welcome.
 */

import { openProject } from "@/shared/services/catalog"
import { loadDirectoryHandle } from "@/core/storage/helpers/filesystem-api.helper"
import type { RestoreResult } from "@/app/router/types/guards.types"

/**
 * Reopens a project from its URL without prompting: a folder handle that needs a fresh grant is reported, not requested.
 * @param projectId - The project id from the URL.
 * @returns What happened.
 */
export async function restoreProject(projectId: string): Promise<RestoreResult> {
  const handle = await loadDirectoryHandle(projectId)
  if (handle && typeof handle.queryPermission === "function") {
    if ((await handle.queryPermission({ mode: "readwrite" })) !== "granted") return "needs-permission"
  }
  return (await openProject(projectId)) ? "ok" : "not-found"
}
