/** The shared catalog file of a project folder, written as RONA (the rules live in core/project). */
import type { Catalog } from "@/core/entities/catalog"
import { updateCatalog as writeCatalog } from "@/core/project/services"
import type { CatalogWrite } from "@/core/project/types"
import { CATALOG_WRITER } from "../constants"

export { hasValidBackup, readCatalog, recoverCatalog } from "@/core/project/services"

/**
 * Changes the catalog: read, apply `mutate` to a copy, re-read, merge and write with a backup of the previous file.
 * @param root - The project folder.
 * @param mutate - Changes the copy it is given and returns whether it changed anything.
 * @returns `written`, `unchanged`, or why it was left alone (`readonly`, `corrupt`).
 */
export function updateCatalog(
  root: FileSystemDirectoryHandle,
  mutate: (catalog: Catalog) => boolean
): Promise<CatalogWrite> {
  return writeCatalog(root, mutate, CATALOG_WRITER)
}
