/** Writing a photo's sidecars next to its original. */
import type { ImageRecord } from "@/core/entities/image-record"
import { DB_VERSION } from "@/core/entities/project-db/constants"
import { writeFileInDirectory } from "@/core/storage/helpers"

/**
 * Writes the `.rona.json` sidecar and a camera-raw (crs:) `.xmp` next to the original.
 * @param handle - The project folder.
 * @param image - The photo.
 * @param extension - The RONA sidecar's extension.
 * @returns True when the RONA sidecar was written.
 */
export async function writeSidecarFiles(
  handle: FileSystemDirectoryHandle,
  image: ImageRecord,
  extension: string
): Promise<boolean> {
  const sidecar = {
    app: "RONA",
    version: DB_VERSION,
    fileName: image.fileName,
    updatedAt: new Date().toISOString(),
    rating: image.rating,
    colorLabel: image.colorLabel,
    flag: image.flag,
    keywords: image.keywords,
    metadata: image.metadata,
    editSettings: image.editSettings,
    masks: image.masks
  }
  const sidecarPath = image.relativePath.replace(/\.[^.]+$/, "") + extension
  const written = await writeFileInDirectory(handle, sidecarPath, JSON.stringify(sidecar, null, 2))

  if (written) {
    // Its failure never affects the .rona.json result. Lazy import keeps the XMP serializer
    // out of the catalog chunk.
    try {
      const { editSettingsToXmpString } = await import("@/core/entities/xmp")
      const xmpPath = image.relativePath.replace(/\.[^.]+$/, "") + ".xmp"
      await writeFileInDirectory(handle, xmpPath, editSettingsToXmpString(image))
    } catch {
      // ignore — XMP sidecar is best-effort
    }
  }
  return written
}
