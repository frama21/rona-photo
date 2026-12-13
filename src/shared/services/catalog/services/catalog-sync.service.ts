/**
 * Catalog + mirror (ADR-0045): on open, the shared catalog is read first and a photo without catalog data is migrated
 * from `images[]`; on every save, rating/label/flag/keywords/collections go to the catalog as well as `images[]`.
 * A readonly or corrupt catalog is never written. Failing to write the catalog never fails the main save.
 */
import { fingerprint, type CatalogStatus } from "@/shared/entities/catalog"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useAppStore } from "@/app/stores"
import type { Collection } from "@/shared/entities/project-db"
import { getFileFromPath } from "@/core/storage/helpers/filesystem-api.helpers"
import {
  adoptFromCatalog,
  applyCatalog,
  collectionSignature,
  hasSharedData,
  mirrorToCatalog,
  sharedSignature
} from "../helpers/catalog-mirror.helpers"
import { readCatalog, updateCatalog } from "./catalog-file.service"
import type { CatalogWrite, CollectionBase, FileInfo } from "../types/catalog-file.types"

/**
 * Sync state of the open project: the last synced signature per photo, the collection ids seen in the catalog, each
 * collection as it was at the last sync (the base of the three-way merge), and the folder it belongs to (a sync that
 * ends after another project was opened leaves the new one's state alone).
 */
let last = new Map<string, string>()
let known = new Set<string>()
let base = new Map<string, CollectionBase>()
let project: FileSystemDirectoryHandle | null = null
/** The revision of the catalog as last seen here: a newer one written by another app is a change to report. */
let seen = 0
/** One sync at a time: each starts from the project as the previous one left it. */
let chain: Promise<unknown> = Promise.resolve()

/**
 * Collections as bases for the next three-way merge.
 * @param collections - The collections as synced.
 * @returns Name and members by id.
 */
const baseOf = (collections: readonly Collection[]) =>
  new Map<string, CollectionBase>(collections.map(k => [k.id, { name: k.name, imageIds: [...k.imageIds] }]))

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
  base = new Map()
  project = handle
  seen = 0
  try {
    const read = await readCatalog(handle)
    seen = read.catalog?.revision ?? 0
    if (read.catalog) {
      applyCatalog(db.images, db.collections, read.catalog)
      known = new Set(read.catalog.collections.map(k => k.id))
      base = baseOf(db.collections.filter(k => known.has(k.id)))
    }
    return read.status
  } catch (err) {
    console.warn("[Catalog] could not read the catalog:", err)
    return "none"
  }
}

/**
 * Mirrors the project's shared data into the catalog (creating it when absent). Never throws. Syncs run one at a
 * time; a collection whose copy here is older than the project's (edited while this save waited) is left for the
 * next sync, so an outdated copy is never taken for the user taking members out.
 * @param handle - The project folder.
 * @param images - The photos.
 * @param collections - The collections.
 * @returns What happened to the catalog, or `failed`.
 */
export function syncCatalog(
  handle: FileSystemDirectoryHandle,
  images: ImageRecord[],
  collections: Collection[]
): Promise<CatalogWrite | "failed"> {
  /**
   * Runs this sync once the previous one ended.
   * @returns What happened.
   */
  const run = () => syncOnce(handle, images, collections)
  const result = chain.then(run, run)
  chain = result.catch(() => undefined)
  return result
}

/**
 * One sync (see `syncCatalog`).
 * @param handle - The project folder.
 * @param images - The photos.
 * @param collections - The collections.
 * @returns What happened to the catalog, or `failed`.
 */
async function syncOnce(
  handle: FileSystemDirectoryHandle,
  images: ImageRecord[],
  collections: Collection[]
): Promise<CatalogWrite | "failed"> {
  const owner = project
  const opfs = useAppStore.getState().catalog.projectMode === "opfs"
  try {
    // Outdated copies: the project's collection differs from the one handed to this sync.
    const live = useAppStore.getState().catalog.collections
    const keep = new Set(
      collections
        .filter(k => {
          const now = live.find(x => x.id === k.id)
          return now !== undefined && collectionSignature(now) !== collectionSignature(k)
        })
        .map(k => k.id)
    )
    const read = await readCatalog(handle)
    if (read.status === "readonly" || read.status === "corrupt") {
      useAppStore.getState().catalog.setCatalogStatus(read.status)
      return read.status
    }
    // Another app repaired it (or it was never damaged): the marks unlock.
    if (read.status === "valid" && useAppStore.getState().catalog.catalogStatus !== "valid" && project === owner)
      useAppStore.getState().catalog.setCatalogStatus("valid")
    if (read.catalog?.writer.app === "rona-photo") seen = read.catalog.revision
    // Catalog first: what RONA has not changed follows the catalog, so defaults never overwrite another app's data.
    if (read.catalog) {
      const adoption = adoptFromCatalog(read.catalog, images, collections, last, known, base, keep)
      const removed = new Set(adoption.removed)
      if (adoption.images.size + adoption.collections.size + adoption.added.length + removed.size > 0) {
        if (project !== owner) return "failed"
        const { catalog } = useAppStore.getState()
        for (const [id, patch] of adoption.images) catalog.updateImage(id, patch)
        useAppStore.setState(s => {
          for (const [id, k] of adoption.collections) {
            const at = s.catalog.collections.findIndex(x => x.id === id)
            if (at >= 0) s.catalog.collections[at] = k
          }
          const ids = new Set(s.catalog.collections.map(k => k.id))
          s.catalog.collections.push(...adoption.added.filter(k => !ids.has(k.id)))
          s.catalog.collections = s.catalog.collections.filter(k => !removed.has(k.id))
        })
        images = images.map(i => (adoption.images.has(i.id) ? { ...i, ...adoption.images.get(i.id) } : i))
        collections = [
          ...collections.filter(k => !removed.has(k.id)).map(k => adoption.collections.get(k.id) ?? k),
          ...adoption.added
        ]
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
      if (img.enhanced || img.missing || have.has(img.relativePath)) continue
      // A photo joins the catalog when its data changed or when it is in a collection (its membership needs an entry).
      if (!inCollection.has(img.id) && (!changed(img.id) || !hasSharedData(img))) continue
      // An OPFS project keeps its photos under `originals/`, the catalog path stays the project-relative one.
      const file =
        (await getFileFromPath(handle, img.relativePath)) ??
        (opfs ? await getFileFromPath(handle, "originals/" + img.relativePath) : null)
      if (file)
        info.set(img.relativePath, { size: file.size, mtime: file.lastModified, fp: await fingerprint(file) })
    }
    let written = new Set<string>()
    const result = await updateCatalog(handle, c => {
      const dirty = mirrorToCatalog(c, images, collections, changed, info, known, base, keep)
      written = new Set(c.collections.map(k => k.id))
      return dirty
    })
    if (project !== owner) return result // another project was opened meanwhile: its sync state stays
    if (result === "readonly" || result === "corrupt") useAppStore.getState().catalog.setCatalogStatus(result)
    if (result === "written" || result === "unchanged") {
      last = sigs
      known = new Set(collections.map(k => k.id))
      const synced = collections.filter(k => written.has(k.id) && !keep.has(k.id))
      for (const [id, b] of baseOf(synced)) base.set(id, b)
      // What is now in the catalog is remembered, so a later delete by another app is told from a new collection;
      // a collection created while this sync ran is not in it yet and stays unflagged.
      const flag = new Set(synced.map(k => k.id))
      if (useAppStore.getState().catalog.collections.some(k => flag.has(k.id) && !k.catalogSynced))
        useAppStore.setState(s => {
          for (const k of s.catalog.collections) if (flag.has(k.id)) k.catalogSynced = true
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

/**
 * The folder the shared catalog of the open project lives in (its folder, or the OPFS folder of an OPFS project).
 * @returns The folder, or null when no project is open.
 */
export const catalogRoot = (): FileSystemDirectoryHandle | null => project

/**
 * The window came back: reads the catalog again so another app's changes apply (the sync adopts them), and says so
 * once when another app wrote a newer revision since this one last looked.
 * @returns The name of the other app when it changed the catalog, else null.
 */
export async function refreshCatalog(): Promise<string | null> {
  const root = project
  const { images, collections, readOnly } = useAppStore.getState().catalog
  if (!root || readOnly) return null
  let by: string | null = null
  try {
    const read = await readCatalog(root)
    const c = read.catalog
    if (c && c.revision > seen && c.writer.app !== "rona-photo") by = c.writer.app
    if (c) seen = c.revision
  } catch (err) {
    console.warn("[Catalog] could not read the catalog:", err)
  }
  await syncCatalog(root, images, collections)
  return by
}
