/** Matching catalog entries to the folder's files, written as RONA (the rules live in core/project). */
import { reconcileCatalog as reconcile, resolveAmbiguity as resolve } from "@/core/project/services"
import type { Ambiguity, CatalogWrite } from "@/core/project/types"
import type { ScannedFile } from "@/core/storage/types"
import { CATALOG_WRITER } from "../constants"

/**
 * Compares the catalog with the folder that was just opened. Never throws.
 * @param handle - The project folder.
 * @param scan - Lists the media files of the folder tree; called only when an entry's path is gone.
 * @returns The entries to ask the user about.
 */
export function reconcileCatalog(
  handle: FileSystemDirectoryHandle,
  scan: () => Promise<ScannedFile[]>
): Promise<Ambiguity[]> {
  return reconcile(handle, scan, CATALOG_WRITER)
}

/**
 * Answers an ambiguity: the entry's file is the chosen candidate, or none of them (it becomes `missing`).
 * @param handle - The project folder.
 * @param id - The catalog entry.
 * @param path - The chosen candidate's path, or null for "none of these".
 * @returns The write result.
 */
export const resolveAmbiguity = (
  handle: FileSystemDirectoryHandle,
  id: string,
  path: string | null
): Promise<CatalogWrite> => resolve(handle, id, path, CATALOG_WRITER)
