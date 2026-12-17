import { openProject, takeNewFiles } from "./project.service"
import { getProjectDirHandle } from "./project-registry.service"
import { importFiles } from "./import-images.service"
import { adoptCatalogAfterImport } from "./catalog-sync.service"

/**
 * Opens a recent project, then imports the files its folder gained since (another app, such as NATA sorting copies
 * into subfolders, or the file manager) and lets their collection memberships from the shared catalog apply.
 * @param projectId - The project id.
 * @returns True when the project opened.
 */
export async function openProjectWithNewFiles(projectId: string): Promise<boolean> {
  if (!(await openProject(projectId))) return false
  const files = takeNewFiles(projectId)
  const handle = getProjectDirHandle(projectId)
  if (files.length > 0 && handle) {
    await importFiles(files, { projectId })
    await adoptCatalogAfterImport(handle)
  }
  return true
}
