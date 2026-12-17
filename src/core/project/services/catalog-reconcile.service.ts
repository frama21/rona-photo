/**
 * Matching on open (design-system/foundations/Katalog.mdx): a catalog path that still exists stays; a lost path is
 * looked up by fingerprint among the files of the project folder tree (only files of the same size are read). One
 * match updates the path, none marks the entry `missing` (metadata kept), several are returned to ask the user.
 */
import { fingerprint, matchCatalog, unresolved, type Catalog, type MatchCandidate } from "@/core/entities/catalog"
import { getFileFromPath } from "@/core/storage/helpers"
import type { ScannedFile } from "@/core/storage/types"
import { readCatalog, updateCatalog } from "./catalog-file.service"
import type { Ambiguity, CatalogWrite } from "../types"

/**
 * Compares the catalog with the folder that was just opened. Never throws: a catalog that cannot be read or written
 * must not stop a project from opening.
 * @param handle - The project folder.
 * @param scan - Lists the media files of the folder tree; called only when an entry's path is gone.
 * @param writer - Who writes the catalog.
 * @returns The entries to ask the user about.
 */
export async function reconcileCatalog(
  handle: FileSystemDirectoryHandle,
  scan: () => Promise<ScannedFile[]>,
  writer: Catalog["writer"]
): Promise<Ambiguity[]> {
  try {
    const read = await readCatalog(handle)
    if (!read.catalog || read.status !== "valid") return []
    const files = read.catalog.files
    const existing = new Set<string>()
    for (const [id, f] of Object.entries(files)) if (await getFileFromPath(handle, f.path)) existing.add(id)
    const lost = unresolved(files, existing)
    const pool = lost.ids.length > 0 ? (await scan()).filter(s => lost.sizes.has(s.file.size)) : []
    const candidates: MatchCandidate[] = await Promise.all(
      pool.map(async s => ({ path: s.relativePath, size: s.file.size, fp: await fingerprint(s.file) }))
    )
    const info = new Map(pool.map(s => [s.relativePath, s.file]))
    const result = matchCatalog(files, existing, candidates)

    const clear = result.found.filter(id => files[id].missing)
    const flag = result.missing.filter(id => !files[id].missing)
    const moved = Object.entries(result.moved)
    if (clear.length + flag.length + moved.length > 0) {
      await updateCatalog(
        handle,
        c => {
          for (const id of clear) delete c.files[id].missing
          for (const id of flag) c.files[id].missing = true
          for (const [id, path] of moved) {
            c.files[id].path = path
            delete c.files[id].missing
          }
          return true
        },
        writer
      )
    }
    return Object.entries(result.ambiguous).map(([id, paths]) => ({
      id,
      path: files[id].path,
      candidates: paths.map(p => ({ path: p, size: info.get(p)!.size, modified: info.get(p)!.lastModified }))
    }))
  } catch (err) {
    console.warn("[Catalog] could not match files:", err)
    return []
  }
}

/**
 * Answers an ambiguity: the entry's file is the chosen candidate, or none of them (it becomes `missing`).
 * @param handle - The project folder.
 * @param id - The catalog entry.
 * @param path - The chosen candidate's path, or null for "none of these".
 * @param writer - Who writes the catalog.
 * @returns The write result.
 */
export const resolveAmbiguity = (
  handle: FileSystemDirectoryHandle,
  id: string,
  path: string | null,
  writer: Catalog["writer"]
): Promise<CatalogWrite> =>
  updateCatalog(
    handle,
    c => {
      const entry = c.files[id]
      if (!entry) return false
      if (path) {
        entry.path = path
        delete entry.missing
      } else entry.missing = true
      return true
    },
    writer
  )
