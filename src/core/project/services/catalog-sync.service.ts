/**
 * Catalog + mirror (ADR-0045): on open, the shared catalog is read first and a photo without catalog data is migrated
 * from `images[]`; on every save, rating/label/flag/keywords/collections go to the catalog as well as `images[]`.
 * A readonly or corrupt catalog is never written. Failing to write the catalog never fails the main save.
 */
import { fingerprint, type Catalog, type CatalogStatus } from "@/core/entities/catalog"
import type { ImageRecord } from "@/core/entities/image-record"
import type { Collection } from "@/core/entities/project-db"
import { serialQueue } from "@/core/helpers"
import { getFileFromPath } from "@/core/storage/helpers"
import {
  adoptFromCatalog,
  applyCatalog,
  collectionSignature,
  hasSharedData,
  mirrorToCatalog,
  sharedSignature
} from "../helpers"
import { readCatalog, updateCatalog } from "./catalog-file.service"
import type { CatalogHost, CatalogWrite, CollectionBase, FileInfo, SyncState } from "../types"

/**
 * Collections as bases for the next three-way merge.
 * @param collections - The collections as synced.
 * @returns Name and members by id.
 */
const baseOf = (collections: readonly Collection[]) =>
  new Map<string, CollectionBase>(collections.map(k => [k.id, { name: k.name, imageIds: [...k.imageIds] }]))

/**
 * Ids of the collections whose copy handed to a sync is older than the project's now (edited while the save waited).
 * @param collections - The collections handed to the sync.
 * @param live - The collections of the open project now.
 * @returns The ids to leave alone this time.
 */
function outdatedCollections(collections: readonly Collection[], live: readonly Collection[]): Set<string> {
  return new Set(
    collections
      .filter(k => {
        const now = live.find(x => x.id === k.id)
        return now !== undefined && collectionSignature(now) !== collectionSignature(k)
      })
      .map(k => k.id)
  )
}

/**
 * Whether a photo gets a new catalog entry now: it has none, is not missing, and its data changed or it is in a
 * collection (its membership needs an entry).
 * @param img - The photo.
 * @param have - Relative paths the catalog lists.
 * @param inCollection - Ids of photos that sit in a collection.
 * @param changed - Whether an id's data changed since the last sync.
 * @returns True when it needs a fingerprint.
 */
function needsEntry(
  img: ImageRecord,
  have: ReadonlySet<string>,
  inCollection: ReadonlySet<string>,
  changed: (id: string) => boolean
): boolean {
  if (img.enhanced || img.missing || have.has(img.relativePath)) return false
  return inCollection.has(img.id) || (changed(img.id) && hasSharedData(img))
}

/**
 * The fingerprint data of the photos that need a new catalog entry (only those: it reads three samples of each file).
 * @param handle - The project folder.
 * @param opfs - An OPFS project keeps its photos under `originals/`; the catalog path stays the project-relative one.
 * @param data - The photos and collections.
 * @param catalog - The catalog as read, if there is one.
 * @param changed - Whether an id's data changed since the last sync.
 * @returns Size, time and fingerprint by relative path.
 */
async function fingerprintsOf(
  handle: FileSystemDirectoryHandle,
  opfs: boolean,
  data: { images: ImageRecord[]; collections: Collection[] },
  catalog: Catalog | null,
  changed: (id: string) => boolean
): Promise<Map<string, FileInfo>> {
  const have = new Set(Object.values(catalog?.files ?? {}).map(f => f.path))
  const inCollection = new Set(data.collections.flatMap(k => k.imageIds))
  const info = new Map<string, FileInfo>()
  for (const img of data.images) {
    if (!needsEntry(img, have, inCollection, changed)) continue
    const file =
      (await getFileFromPath(handle, img.relativePath)) ??
      (opfs ? await getFileFromPath(handle, "originals/" + img.relativePath) : null)
    if (file)
      info.set(img.relativePath, { size: file.size, mtime: file.lastModified, fp: await fingerprint(file) })
  }
  return info
}

/**
 * Creates the catalog sync of one tab.
 * @param host - Holds the open project and applies what the catalog changes in it.
 * @returns The sync.
 */
export function createCatalogSync(host: CatalogHost) {
  const states = new Map<string, SyncState>()
  /** The state of the project in the store. */
  let open: SyncState | null = null
  /** One sync at a time: each starts from the project as the previous one left it. */
  const inTurn = serialQueue()

  /**
   * Applies the catalog to a database that is about to be loaded. The sync state follows with `commit`, in the same step
   * that puts the project into the store: a project that is never loaded leaves no trace.
   * @param handle - The project folder.
   * @param db - The database as read (its photos and collections are mutated).
   * @returns The catalog status (`none` when the folder has no catalog yet) and `commit`.
   */
  async function readCatalogForOpen(
    handle: FileSystemDirectoryHandle,
    db: { id?: string; settings?: { mode: string }; images: ImageRecord[]; collections: Collection[] }
  ): Promise<{ status: "none" | CatalogStatus; commit: () => void }> {
    const state: SyncState = {
      id: db.id ?? host.current().projectId ?? "",
      root: handle,
      opfs: (db.settings?.mode ?? host.current().projectMode) === "opfs",
      last: new Map(),
      known: new Set(),
      base: new Map(),
      seen: 0
    }
    let status: "none" | CatalogStatus = "none"
    try {
      const read = await readCatalog(handle)
      status = read.status
      state.seen = read.catalog?.revision ?? 0
      if (read.catalog) {
        applyCatalog(db.images, db.collections, read.catalog)
        const listed = new Set(Object.values(read.catalog.files).map(f => f.path))
        for (const i of db.images) if (listed.has(i.relativePath)) state.last.set(i.id, sharedSignature(i))
        state.known = new Set(read.catalog.collections.map(k => k.id))
        state.base = baseOf(db.collections.filter(k => state.known.has(k.id)))
      }
    } catch (err) {
      console.warn("[Catalog] could not read the catalog:", err)
    }
    return {
      status,
      commit: () => {
        states.set(state.id, state)
        open = state
      }
    }
  }

  /**
   * Applies the catalog to a database and starts its sync state at once (see `readCatalogForOpen`).
   * @param args - The project folder, and the database as read (its photos and collections are mutated).
   * @returns The catalog status.
   */
  async function applyCatalogOnOpen(
    ...args: Parameters<typeof readCatalogForOpen>
  ): Promise<"none" | CatalogStatus> {
    const { status, commit } = await readCatalogForOpen(...args)
    commit()
    return status
  }

  /**
   * Mirrors the project's shared data into the catalog (creating it when absent). Never throws. Syncs run one at a
   * time; a collection whose copy here is older than the project's (edited while this save waited) is left for the
   * next sync, so an outdated copy is never taken for the user taking members out.
   * @param handle - The project folder.
   * @param images - The photos.
   * @param collections - The collections.
   * @param projectId - The project they belong to; the open one by default.
   * @returns What happened to the catalog, or `failed`.
   */
  function syncCatalog(
    handle: FileSystemDirectoryHandle,
    images: ImageRecord[],
    collections: Collection[],
    projectId = open?.id
  ): Promise<CatalogWrite | "failed"> {
    const state = projectId === undefined ? undefined : states.get(projectId)
    if (!state) return Promise.resolve("failed")
    return inTurn(() => syncOnce(state, handle, images, collections))
  }

  /**
   * Takes what another app changed in the catalog into the project (when it is the open one) and into the data this
   * sync goes on with.
   * @param catalog - The catalog as read.
   * @param state - The project's sync state.
   * @param images - The photos.
   * @param collections - The collections.
   * @param keep - Collections to leave alone this time.
   * @param isOpen - Whether the project is still the one in the store.
   * @returns The photos and collections with the catalog's changes.
   */
  function adoptCatalog(
    catalog: Catalog,
    state: SyncState,
    images: ImageRecord[],
    collections: Collection[],
    keep: ReadonlySet<string>,
    isOpen: () => boolean
  ): { images: ImageRecord[]; collections: Collection[] } {
    const adoption = adoptFromCatalog(catalog, images, collections, state.last, state.known, state.base, keep)
    const removed = new Set(adoption.removed)
    if (adoption.images.size + adoption.collections.size + adoption.added.length + removed.size === 0)
      return { images, collections }
    // A project that was just left takes these from the catalog when it opens again.
    if (isOpen()) host.adopt(adoption)
    return {
      images: images.map(i => (adoption.images.has(i.id) ? { ...i, ...adoption.images.get(i.id) } : i)),
      collections: [
        ...collections.filter(k => !removed.has(k.id)).map(k => adoption.collections.get(k.id) ?? k),
        ...adoption.added
      ]
    }
  }

  /**
   * Remembers what is now in the catalog, after a write or when there was nothing to write.
   * @param state - The project's sync state.
   * @param sigs - The photo and collection signatures that were synced.
   * @param collections - The collections that were synced.
   * @param written - Ids of the collections the catalog holds now.
   * @param keep - Collections that were left alone this time.
   * @param isOpen - Whether the project is still the one in the store.
   */
  function remember(
    state: SyncState,
    sigs: Map<string, string>,
    collections: Collection[],
    written: ReadonlySet<string>,
    keep: ReadonlySet<string>,
    isOpen: () => boolean
  ): void {
    state.last = sigs
    state.known = new Set(collections.map(k => k.id))
    const synced = collections.filter(k => written.has(k.id) && !keep.has(k.id))
    for (const [id, b] of baseOf(synced)) state.base.set(id, b)
    // What is now in the catalog is remembered, so a later delete by another app is told from a new collection;
    // a collection created while this sync ran is not in it yet and stays unflagged.
    const flag = new Set(synced.map(k => k.id))
    if (isOpen() && host.current().collections.some(k => flag.has(k.id) && !k.catalogSynced)) host.markSynced(flag)
  }

  /**
   * Mirrors the (adopted) photos and collections into the catalog and remembers the outcome.
   * @param state - The project's sync state.
   * @param handle - The project folder.
   * @param data - The photos and collections to mirror.
   * @param catalog - The catalog as read, if there is one.
   * @param keep - Collections to leave alone this time.
   * @param isOpen - Whether the project is still the one in the store.
   * @returns What happened to the catalog.
   */
  async function mirrorOnce(
    state: SyncState,
    handle: FileSystemDirectoryHandle,
    data: { images: ImageRecord[]; collections: Collection[] },
    catalog: Catalog | null,
    keep: ReadonlySet<string>,
    isOpen: () => boolean
  ): Promise<CatalogWrite> {
    const { images, collections } = data
    const sigs = new Map<string, string>([
      ...images.map(i => [i.id, sharedSignature(i)] as const),
      ...collections.map(k => [k.id, collectionSignature(k)] as const)
    ])
    /**
     * Whether an id's data changed since the last sync.
     * @param id - A photo or collection id.
     * @returns True when changed.
     */
    const changed = (id: string) => sigs.get(id) !== state.last.get(id)
    const info = await fingerprintsOf(handle, state.opfs, data, catalog, changed)
    let written = new Set<string>()
    const result = await updateCatalog(
      handle,
      c => {
        const dirty = mirrorToCatalog(c, {
          images,
          collections,
          changed,
          info,
          newId: host.newId,
          known: state.known,
          base: state.base,
          keep
        })
        written = new Set(c.collections.map(k => k.id))
        return dirty
      },
      host.writer
    )
    if ((result === "readonly" || result === "corrupt") && isOpen()) host.setStatus(result)
    if (result === "written" || result === "unchanged") remember(state, sigs, collections, written, keep, isOpen)
    return result
  }

  /**
   * One sync (see `syncCatalog`).
   * @param state - The project's sync state.
   * @param handle - The project folder.
   * @param images - The photos.
   * @param collections - The collections.
   * @returns What happened to the catalog, or `failed`.
   */
  async function syncOnce(
    state: SyncState,
    handle: FileSystemDirectoryHandle,
    images: ImageRecord[],
    collections: Collection[]
  ): Promise<CatalogWrite | "failed"> {
    /**
     * Whether the project is (still) the one in the store: only then is anything of it changed there.
     * @returns True when it is.
     */
    const isOpen = () => open === state && (!state.id || host.current().projectId === state.id)
    try {
      // Outdated copies: the project's collection differs from the one handed to this sync.
      const keep = outdatedCollections(collections, isOpen() ? host.current().collections : collections)
      const read = await readCatalog(handle)
      if (read.status === "readonly" || read.status === "corrupt") {
        if (isOpen()) host.setStatus(read.status)
        return read.status
      }
      // Another app repaired it (or it was never damaged): the marks unlock.
      if (read.status === "valid" && host.current().catalogStatus !== "valid" && isOpen()) host.setStatus("valid")
      if (read.catalog?.writer.app === host.writer.app) state.seen = read.catalog.revision
      // Catalog first: what RONA has not changed follows the catalog, so defaults never overwrite another app's data.
      const data = read.catalog
        ? adoptCatalog(read.catalog, state, images, collections, keep, isOpen)
        : { images, collections }
      return await mirrorOnce(state, handle, data, read.catalog, keep, isOpen)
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
  function adoptCatalogAfterImport(handle: FileSystemDirectoryHandle): Promise<CatalogWrite | "failed"> {
    const { projectId, images, collections } = host.current()
    // The project was closed or switched during the import: what is open now says nothing about this catalog.
    if (open?.root !== handle || open.id !== projectId) return Promise.resolve("failed")
    return syncCatalog(handle, images, collections, projectId)
  }

  /**
   * The folder the shared catalog of the open project lives in (its folder, or the OPFS folder of an OPFS project).
   * @returns The folder, or null when no project is open.
   */
  const catalogRoot = (): FileSystemDirectoryHandle | null => open?.root ?? null

  /**
   * The window came back: reads the catalog again so another app's changes apply (the sync adopts them), and says so
   * once when another app wrote a newer revision since this one last looked.
   * @returns The name of the other app when it changed the catalog, else null.
   */
  async function refreshCatalog(): Promise<string | null> {
    const state = open
    const { projectId, images, collections, readOnly } = host.current()
    if (state?.id !== projectId || readOnly) return null
    let by: string | null = null
    try {
      const read = await readCatalog(state.root)
      const c = read.catalog
      if (c && c.revision > state.seen && c.writer.app !== host.writer.app) by = c.writer.app
      if (c) state.seen = c.revision
    } catch (err) {
      console.warn("[Catalog] could not read the catalog:", err)
    }
    await syncCatalog(state.root, images, collections, state.id)
    return by
  }

  return {
    readCatalogForOpen,
    applyCatalogOnOpen,
    syncCatalog,
    adoptCatalogAfterImport,
    catalogRoot,
    refreshCatalog
  }
}
