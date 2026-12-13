import { useAppStore } from "@/app/stores"
import { ensureHandlePermission } from "@/core/storage/helpers/filesystem-api.helpers"
import { getProjectDirHandle } from "@/shared/services/catalog"
import type { ExportDestination } from "@/features/export/types/export.types"
import { pickExportFolder } from "./export.service"

/**
 * Makes sure the export may write where it is going, from the Export click (a user gesture, so the browser can ask):
 * a remembered folder whose permission lapsed asks again, and a refused or unusable one opens the picker. Next to
 * the originals asks for the project folder. Downloads and Share need nothing.
 * @param kind - The destination kind.
 * @param folder - The chosen folder, if any.
 * @returns The folder to write to (null for kinds without one), or false when the user cancelled or refused.
 */
export async function ensureDestinationAccess(
  kind: ExportDestination["kind"],
  folder: FileSystemDirectoryHandle | null
): Promise<FileSystemDirectoryHandle | null | false> {
  if (kind === "source") {
    const projectId = useAppStore.getState().catalog.projectId
    const root = projectId ? getProjectDirHandle(projectId) : null
    return root && (await ensureHandlePermission(root, "readwrite").catch(() => false)) ? null : false
  }
  if (kind !== "folder") return null
  if (folder && (await ensureHandlePermission(folder, "readwrite").catch(() => false))) return folder
  return (await pickExportFolder()) ?? false
}

/**
 * Decodes an image URL (a thumbnail's object URL) into a bitmap through an `<img>`: the CSP's `connect-src` forbids
 * `fetch` of `blob:` URLs, while `img-src` allows them.
 * @param url - The image URL.
 * @returns The decoded bitmap.
 */
export async function bitmapFromUrl(url: string): Promise<ImageBitmap> {
  const img = new Image()
  img.src = url
  await img.decode()
  return createImageBitmap(img)
}
