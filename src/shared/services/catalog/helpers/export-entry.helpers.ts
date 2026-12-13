import type { Catalog, CatalogFile, CatalogSource } from "@/shared/entities/catalog"
import { uuid } from "@/shared/helpers/uuid.helpers"
import type { FileInfo } from "../types/catalog-file.types"

/**
 * Records an exported file in the catalog (E3-5). A new file gets an entry holding the source link and a one-time
 * copy of the original's rating, label, flag and keywords; a file already in the catalog (a re-export to the same
 * path) only gets its fingerprint, size, modified time and source updated, so marks the user changed on it stay.
 * @param c - The catalog copy (mutated).
 * @param path - The exported file's path relative to the project folder.
 * @param info - Its size, modified time and fingerprint.
 * @param source - The original photo: its path, fingerprint and the exporting app.
 * @param marks - The original's shared fields, copied for a new entry.
 * @returns True when the catalog changed.
 */
export function recordExport(
  c: Catalog,
  path: string,
  info: FileInfo,
  source: CatalogSource,
  marks: Pick<CatalogFile, "rating" | "colorLabel" | "flag" | "keywords">
): boolean {
  const existing = Object.values(c.files).find(f => f.path === path)
  if (!existing) {
    c.files[uuid()] = { path, ...info, ...marks, keywords: [...marks.keywords], source }
    return true
  }
  const same =
    existing.fp === info.fp &&
    existing.size === info.size &&
    existing.mtime === info.mtime &&
    JSON.stringify(existing.source) === JSON.stringify(source)
  if (same && !existing.missing) return false
  Object.assign(existing, info, { source })
  delete existing.missing
  return true
}
