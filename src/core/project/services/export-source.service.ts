/**
 * Provenance of exported files (E3-5): an export written inside the project folder gets a catalog entry that links
 * back to the original photo. Goes through `updateCatalog`, the one serialized writer.
 */
import { fingerprint, type Catalog } from "@/core/entities/catalog"
import type { ImageRecord } from "@/core/entities/image-record"
import { getFileFromPath } from "@/core/storage/helpers"
import { recordExport, shared } from "../helpers"
import { updateCatalog } from "./catalog-file.service"
import type { CatalogWrite } from "../types"

/**
 * Writes (or updates) the catalog entry of a file just exported into the project folder. Never throws: a failed
 * catalog write must not fail the export.
 * @param root - The project folder.
 * @param path - The exported file's path relative to it.
 * @param image - The photo it was exported from (its current marks are copied once).
 * @param writer - Who writes the catalog.
 * @param newId - Names a new entry.
 * @returns What happened to the catalog, or `failed` (including an original that cannot be read).
 */
export async function recordExportedFile(
  root: FileSystemDirectoryHandle,
  path: string,
  image: ImageRecord,
  writer: Catalog["writer"],
  newId: () => string
): Promise<CatalogWrite | "failed"> {
  // The export replaced the original itself (same name next to it): there is no new file to link.
  if (path === image.relativePath) return "unchanged"
  try {
    const [out, original] = await Promise.all([
      getFileFromPath(root, path),
      getFileFromPath(root, image.relativePath)
    ])
    if (!out || !original) return "failed"
    const info = { size: out.size, mtime: out.lastModified, fp: await fingerprint(out) }
    const source = { path: image.relativePath, fp: await fingerprint(original), app: "rona-photo" }
    return await updateCatalog(root, c => recordExport(c, path, info, source, shared(image), newId), writer)
  } catch (err) {
    console.warn("[Catalog] could not record the export:", err)
    return "failed"
  }
}
