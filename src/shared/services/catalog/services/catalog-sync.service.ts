/**
 * Catalog + mirror (ADR-0045): on open, the shared catalog is read first and a photo without catalog data is migrated
 * from `images[]`; on every save, rating/label/flag/keywords/collections go to the catalog as well as `images[]`.
 * A readonly or corrupt catalog is never written. Failing to write the catalog never fails the main save.
 */
import { fingerprint, type CatalogStatus } from "@/shared/entities/catalog"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useAppStore } from "@/app/stores"
import type { Collection } from "@/shared/entities/project-db"
import { getFileFromPath } from "@/core/storage/helpers/filesystem-api.helper"
import {
  adoptFromCatalog,
  applyCatalog,
  collectionSignature,
  hasSharedData,
  mirrorToCatalog,
  sharedSignature
} from "../helpers/catalog-mirror.helper"
import { readCatalog, updateCatalog } from "./catalog-file.service"
import type { CatalogWrite, FileInfo } from "../types/catalog-file.types"

/** The last synced signature per photo or collection id, and the collection ids seen in the catalog. */
let last = new Map<string, string>()
let known = new Set<string>()

/**
 * Applies the catalog to a database that is about to be loaded, and resets the sync state.
 * @param handle - The project folder.
 * @param db - The database as read (its photos and collections are mutated).
 * @returns The catalog status (`none` when the folder has no catalog yet).
 */
export async function applyCatalogOnOpen(
  handle: FileSystemDirectoryHandle,
  db: { images: ImageRecord[]; collections: Collection[] }
): Promise<"none" | CatalogStatus> {
  last = new Map()
  known = new Set()
  try {
    const read = await readCatalog(handle)
    if (read.catalog) {
      applyCatalog(db.images, db.collections, read.catalog)
      known = new Set(read.catalog.collections.map(k => k.id))
    }
    return read.status
  } catch (err) {
    console.warn("[Catalog] could not read the catalog:", err)
    return "none"
  }
}

/**
 * Mirrors the project's shared data into the catalog (creating it when absent). Never throws.
 * @param handle - The project folder.
 * @param images - The photos.
 * @param collections - The collections.
 * @returns What happened to the catalog, or `failed`.
 */
export async function syncCatalog(
  handle: FileSystemDirectoryHandle,
  images: ImageRecord[],
  collections: Collection[]
): Promise<CatalogWrite | "failed"> {
  try {
    const read = await readCatalog(handle)
    if (read.status === "readonly" || read.status === "corrupt") {
      useAppStore.getState().catalog.setCatalogStatus(read.status)
      return read.status
    }
    // Catalog first: what RONA has not changed follows the catalog, so defaults never overwrite another app's data.
    if (read.catalog) {
      const adoption = adoptFromCatalog(read.catalog, images, collections, last, known)
      if (adoption.images.size + adoption.collections.size + adoption.added.length > 0) {
        const { catalog } = useAppStore.getState()
        for (const [id, patch] of adoption.images) catalog.updateImage(id, patch)
        useAppStore.setState(s => {
          for (const [id, k] of adoption.collections) {
            const at = s.catalog.collections.findIndex(x => x.id === id)
            if (at >= 0) s.catalog.collections[at] = k
          }
          s.catalog.collections.push(...adoption.added)
        })
        images = images.map(i => (adoption.images.has(i.id) ? { ...i, ...adoption.images.get(i.id) } : i))
        collections = [...collections.map(k => adoption.collections.get(k.id) ?? k), ...adoption.added]
      }
    }
    const sigs = new Map<string, string>([
      ...images.map(i => [i.id, sharedSignature(i)] as const),
      ...collections.map(k => [k.id, collectionSignature(k)] as const)
    ])
    /**
     * Whether an id's data changed since the last sync.
     * @param id - A photo or collection id.
     * @returns True when changed.
     */
    const changed = (id: string) => sigs.get(id) !== last.get(id)
    // Photos that need a new entry get their fingerprint now (only those: it reads three samples of each file).
    const have = new Set(Object.values(read.catalog?.files ?? {}).map(f => f.path))
    const inCollection = new Set(collections.flatMap(k => k.imageIds))
    const info = new Map<string, FileInfo>()
    for (const img of images) {
      if (img.enhanced || img.missing || have.has(img.relativePath) || !changed(img.id)) continue
      if (!hasSharedData(img) && !inCollection.has(img.id)) continue
      const file = await getFileFromPath(handle, img.relativePath)
      if (file)
        info.set(img.relativePath, { size: file.size, mtime: file.lastModified, fp: await fingerprint(file) })
    }
    const result = await updateCatalog(handle, c => mirrorToCatalog(c, images, collections, changed, info, known))
    if (result === "readonly" || result === "corrupt") useAppStore.getState().catalog.setCatalogStatus(result)
    if (result === "written" || result === "unchanged") {
      last = sigs
      known = new Set(collections.map(k => k.id))
      // Everything now in the catalog is remembered, so a later delete by another app is told from a new collection.
      if (useAppStore.getState().catalog.collections.some(k => !k.catalogSynced))
        useAppStore.setState(s => {
          for (const k of s.catalog.collections) k.catalogSynced = true
        })
    }
    return result
  } catch (err) {
    console.warn("[Catalog] could not update the catalog:", err)
    return "failed"
  }
}

/**
 * Re-applies the catalog's collection membership after unknown files were imported (on open they were not photos yet,
 * so their collection memberships were dropped; a later edit would then remove them from the catalog).
 * @param handle - The project folder.
 * @returns What happened to the catalog, or `failed`.
 */
export function adoptCatalogAfterImport(handle: FileSystemDirectoryHandle): Promise<CatalogWrite | "failed"> {
  const { images, collections } = useAppStore.getState().catalog
  return syncCatalog(handle, images, collections)
}
