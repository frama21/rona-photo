/** Provenance of exported files (E3-5), written as RONA (the rules live in core/project). */
import type { ImageRecord } from "@/core/entities/image-record"
import { recordExportedFile as record } from "@/core/project/services"
import type { CatalogWrite } from "@/core/project/types"
import { uuid } from "@/shared/helpers"
import { CATALOG_WRITER } from "../constants"

/**
 * Writes (or updates) the catalog entry of a file just exported into the project folder. Never throws.
 * @param root - The project folder.
 * @param path - The exported file's path relative to it.
 * @param image - The photo it was exported from.
 * @returns What happened to the catalog, or `failed`.
 */
export function recordExportedFile(
  root: FileSystemDirectoryHandle,
  path: string,
  image: ImageRecord
): Promise<CatalogWrite | "failed"> {
  return record(root, path, image, CATALOG_WRITER, uuid)
}
