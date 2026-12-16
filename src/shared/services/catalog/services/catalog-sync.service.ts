/** Wires the app store to the catalog sync of core/project (ADR-0045). */
import type { ImageRecord } from "@/core/entities/image-record"
import type { Collection } from "@/core/entities/project-db"
import { createCatalogSync } from "@/core/project/services"
import type { Adoption, CatalogWrite } from "@/core/project/types"
import { useAppStore } from "@/app/stores"
import { uuid } from "@/shared/helpers"
import { CATALOG_WRITER } from "../constants"

/**
 * Puts what the catalog changed into the open project.
 * @param adoption - Photos and collections to patch, add or remove.
 */
function adopt(adoption: Adoption): void {
  const { catalog } = useAppStore.getState()
  for (const [id, patch] of adoption.images) catalog.updateImage(id, patch)
  const removed = new Set(adoption.removed)
  useAppStore.setState(s => {
    for (const [id, k] of adoption.collections) {
      const at = s.catalog.collections.findIndex(x => x.id === id)
      if (at >= 0) s.catalog.collections[at] = k
    }
    const ids = new Set(s.catalog.collections.map(k => k.id))
    s.catalog.collections.push(...adoption.added.filter(k => !ids.has(k.id)))
    s.catalog.collections = s.catalog.collections.filter(k => !removed.has(k.id))
  })
}

const sync = createCatalogSync({
  current: () => useAppStore.getState().catalog,
  setStatus: status => useAppStore.getState().catalog.setCatalogStatus(status),
  adopt,
  markSynced: ids =>
    useAppStore.setState(s => {
      for (const k of s.catalog.collections) if (ids.has(k.id)) k.catalogSynced = true
    }),
  writer: CATALOG_WRITER,
  newId: uuid
})

/**
 * Applies the catalog to a database that is about to be loaded; `commit` starts its sync state.
 * @param handle - The project folder.
 * @param db - The database as read (its photos and collections are mutated).
 * @returns The catalog status and `commit`.
 */
export function readCatalogForOpen(
  handle: FileSystemDirectoryHandle,
  db: { id?: string; settings?: { mode: string }; images: ImageRecord[]; collections: Collection[] }
): ReturnType<typeof sync.readCatalogForOpen> {
  return sync.readCatalogForOpen(handle, db)
}

/**
 * Applies the catalog to a database and starts its sync state at once.
 * @param args - The project folder, and the database as read.
 * @returns The catalog status.
 */
export function applyCatalogOnOpen(
  ...args: Parameters<typeof readCatalogForOpen>
): ReturnType<typeof sync.applyCatalogOnOpen> {
  return sync.applyCatalogOnOpen(...args)
}

/**
 * Mirrors the project's shared data into the catalog. Never throws.
 * @param handle - The project folder.
 * @param images - The photos.
 * @param collections - The collections.
 * @param projectId - The project they belong to; the open one by default.
 * @returns What happened to the catalog, or `failed`.
 */
export function syncCatalog(
  handle: FileSystemDirectoryHandle,
  images: ImageRecord[],
  collections: Collection[],
  projectId?: string
): Promise<CatalogWrite | "failed"> {
  return sync.syncCatalog(handle, images, collections, projectId)
}

/**
 * Re-applies the catalog's collection membership after unknown files were imported.
 * @param handle - The project folder.
 * @returns What happened to the catalog, or `failed`.
 */
export function adoptCatalogAfterImport(handle: FileSystemDirectoryHandle): Promise<CatalogWrite | "failed"> {
  return sync.adoptCatalogAfterImport(handle)
}

/**
 * The folder the shared catalog of the open project lives in.
 * @returns The folder, or null when no project is open.
 */
export const catalogRoot = (): FileSystemDirectoryHandle | null => sync.catalogRoot()

/**
 * The window came back: reads the catalog again so another app's changes apply.
 * @returns The name of the other app when it changed the catalog, else null.
 */
export function refreshCatalog(): Promise<string | null> {
  return sync.refreshCatalog()
}
