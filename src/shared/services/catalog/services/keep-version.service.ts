/** No version of a project is dropped before it is kept as a file, and a missing backup is said out loud. */
import { storage } from "@/core/storage/services"
import type { ProjectDB } from "@/shared/entities/project-db"
import { toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"

/**
 * Keeps a version that is about to lose beside the project's database, and says where.
 * @param db - The version.
 * @param handle - The project folder, or null for browser storage.
 * @param at - Names the file; the same time replaces the same copy.
 * @returns False when it could not be written (a toast says so): the version must then not be dropped.
 */
export async function keepLosingVersion(
  db: ProjectDB,
  handle: FileSystemDirectoryHandle | null,
  at = new Date()
): Promise<boolean> {
  const name = await storage.writeConflictCopy(db.id, db, handle, at)
  toast(
    name
      ? { type: "info", title: t("project.version-kept-toast", { name }) }
      : { type: "error", title: t("project.version-not-kept-toast") }
  )
  return name !== null
}

let backupWarned = false

/** Says that the save landed but the version before it could not be kept as a backup (once per visit). */
export function warnBackupFailed(): void {
  if (backupWarned) return
  backupWarned = true
  toast({ type: "warning", title: t("project.backup-failed-toast") })
}
