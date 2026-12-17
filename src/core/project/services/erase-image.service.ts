/**
 * Permanent deletion of one photo's source file (PRD FR-META-003). The only code that destroys a user's original:
 * callers must have asked first.
 */
import { displayThumbName, SOURCE_SIG, type ImageRecord } from "@/core/entities/image-record"
import { deleteFileInDirectory } from "@/core/storage/helpers"
import { storage } from "@/core/storage/services"
import { DELETE_REFUSED } from "../constants"

/**
 * Erases one photo's source file (and our sidecars) and its stored assets; throws when the original survives.
 * @param projectId - The open project.
 * @param image - The photo.
 * @param handle - The project folder, or null for a browser-storage project.
 * @param sig - The photo's current thumbnail signature, if any.
 * @param sidecarExtension - The RONA sidecar's extension.
 */
export async function eraseImage(
  projectId: string,
  image: ImageRecord,
  handle: FileSystemDirectoryHandle | null,
  sig: string | undefined,
  sidecarExtension: string
): Promise<void> {
  if (handle) {
    const ok = await deleteFileInDirectory(handle, image.relativePath)
    if (!ok) throw new Error(DELETE_REFUSED)
    // Sidecars RONA wrote are ours to remove, best-effort: an orphaned .xmp is untidy, not a failure.
    const stem = image.relativePath.replace(/\.[^.]+$/, "")
    for (const path of [stem + sidecarExtension, stem + ".xmp"]) await deleteFileInDirectory(handle, path)
  } else {
    await storage.deleteOriginal(projectId, image.relativePath)
  }
  // An AI-enhanced photo's DNG is in the browser's storage, in one of two places (see enhance-image).
  if (image.enhanced)
    for (const path of [`${image.id}.dng`, `${image.id}-2.dng`]) await storage.deleteOriginal(projectId, path)
  // Include the current content-addressed thumbnail generation so a later
  // re-import cannot resurrect this photo's pixels.
  const gens = sig && sig !== SOURCE_SIG ? [displayThumbName(image.id, sig)] : []
  await storage.deleteAssetsFor(projectId, image.id, gens)
}
