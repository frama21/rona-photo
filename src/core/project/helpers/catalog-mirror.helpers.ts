import type { Catalog, CatalogFile } from "@/core/entities/catalog"
import type { ImageRecord } from "@/core/entities/image-record"
import type { Collection } from "@/core/entities/project-db"
import { CATALOG_COLORS as COLORS } from "../constants"
import type { Adoption, CollectionBase, MirrorInput } from "../types"

/**
 * The shared fields of a photo as the catalog stores them ("none" is null there).
 * @param img - The photo.
 * @returns The rating, label, flag and keywords.
 */
export function shared(img: ImageRecord): Pick<CatalogFile, "rating" | "colorLabel" | "flag" | "keywords"> {
  return {
    rating: img.rating,
    colorLabel: COLORS.has(img.colorLabel) ? (img.colorLabel as CatalogFile["colorLabel"]) : null,
    flag: img.flag === "none" ? null : img.flag,
    keywords: img.keywords
  }
}

/**
 * Whether a photo has anything the catalog would hold (lazy entries: a default photo gets none).
 * @param img - The photo.
 * @returns True when rating, label, flag or keywords are set.
 */
export const hasSharedData = (img: ImageRecord): boolean => {
  const s = shared(img)
  return s.rating > 0 || s.colorLabel !== null || s.flag !== null || s.keywords.length > 0
}

/**
 * A change signature of what the catalog mirrors for one photo.
 * @param img - The photo.
 * @returns A string that differs when a shared field differs.
 */
export const sharedSignature = (img: ImageRecord): string => JSON.stringify(shared(img))

/**
 * A change signature of a collection.
 * @param c - The collection.
 * @returns A string that differs when its name or members differ.
 */
export const collectionSignature = (c: Collection): string => JSON.stringify([c.name, c.imageIds])

/**
 * Catalog first: every photo with a catalog entry (matched by path) takes its rating, label, flag and keywords from
 * it; catalog collections replace or join the project's. A photo without an entry keeps what `images[]` says.
 * @param images - The project's photos (mutated).
 * @param collections - The project's collections (mutated in place).
 * @param c - The catalog.
 */
export function applyCatalog(images: ImageRecord[], collections: Collection[], c: Catalog): void {
  const idByPath = new Map(Object.entries(c.files).map(([id, f]) => [f.path, id]))
  const imageByFile = new Map<string, string>()
  for (const img of images) {
    const fid = idByPath.get(img.relativePath)
    const e = fid ? c.files[fid] : undefined
    if (!fid || !e) continue
    imageByFile.set(fid, img.id)
    img.rating = e.rating
    img.colorLabel = e.colorLabel ?? "none"
    img.flag = e.flag ?? "none"
    img.keywords = [...e.keywords]
    img.source = e.source ? { ...e.source } : undefined
  }
  // Synced before but gone from the catalog: another app deleted it.
  const inCatalog = new Set(c.collections.map(k => k.id))
  for (let i = collections.length - 1; i >= 0; i--)
    if (collections[i].catalogSynced && !inCatalog.has(collections[i].id)) collections.splice(i, 1)
  for (const k of c.collections) {
    const imageIds = k.fileIds.map(f => imageByFile.get(f)).filter((x): x is string => !!x)
    const mine = collections.find(x => x.id === k.id)
    if (mine) {
      mine.name = k.name
      mine.imageIds = imageIds
      mine.catalogSynced = true
    } else collections.push({ id: k.id, name: k.name, imageIds, createdAt: k.createdAt, catalogSynced: true })
  }
}

/**
 * Mirrors the shared fields of one existing catalog entry from its photo, when the photo changed since the last sync.
 * @param e - The catalog entry (mutated).
 * @param img - The photo.
 * @param changed - Whether a photo's data changed since the last sync, by id.
 * @returns True when the entry changed.
 */
function mirrorEntry(e: CatalogFile, img: ImageRecord, changed: (id: string) => boolean): boolean {
  const s = shared(img)
  if (
    !changed(img.id) ||
    JSON.stringify([e.rating, e.colorLabel, e.flag, e.keywords]) === JSON.stringify(Object.values(s))
  )
    return false
  Object.assign(e, s, { keywords: [...s.keywords] })
  return true
}

/**
 * Mirrors one photo: updates its entry, or creates one the first time it has data worth sharing.
 * @param c - The catalog copy (mutated).
 * @param img - The photo.
 * @param idByPath - The catalog's file ids by relative path.
 * @param inCollection - Ids of photos that sit in a collection.
 * @param input - What the mirror works from.
 * @returns The photo's file id (undefined without an entry) and whether the catalog changed.
 */
function mirrorPhoto(
  c: Catalog,
  img: ImageRecord,
  idByPath: ReadonlyMap<string, string>,
  inCollection: ReadonlySet<string>,
  input: MirrorInput
): { fid: string | undefined; dirty: boolean } {
  const fid = idByPath.get(img.relativePath)
  const e = fid ? c.files[fid] : undefined
  if (e && fid) return { fid, dirty: mirrorEntry(e, img, input.changed) }
  if (!hasSharedData(img) && !inCollection.has(img.id)) return { fid, dirty: false }
  const fi = input.info.get(img.relativePath)
  if (!fi) return { fid: undefined, dirty: false }
  const created = input.newId()
  const s = shared(img)
  c.files[created] = { path: img.relativePath, ...fi, ...s, keywords: [...s.keywords] }
  return { fid: created, dirty: true }
}

/**
 * Mirrors the photos into the catalog's files.
 * @param c - The catalog copy (mutated).
 * @param input - What the mirror works from.
 * @returns Whether the catalog changed, and the file id of each photo that has an entry, by photo id.
 */
function mirrorFiles(c: Catalog, input: MirrorInput): { dirty: boolean; fileOf: Map<string, string> } {
  let dirty = false
  const idByPath = new Map(Object.entries(c.files).map(([id, f]) => [f.path, id]))
  const inCollection = new Set(input.collections.flatMap(k => k.imageIds))
  const fileOf = new Map<string, string>()
  for (const img of input.images) {
    if (img.enhanced) continue
    const r = mirrorPhoto(c, img, idByPath, inCollection, input)
    dirty ||= r.dirty
    if (r.fid) fileOf.set(img.id, r.fid)
  }
  return { dirty, fileOf }
}

/**
 * Mirrors one collection that is already in the catalog: only what RONA changed since its base goes over.
 * @param existing - The catalog's collection (mutated).
 * @param k - RONA's collection.
 * @param b - The collection as it was at the last sync.
 * @param filesOf - The catalog file ids of photos.
 * @returns True when the catalog's collection changed.
 */
function mirrorCollection(
  existing: Catalog["collections"][number],
  k: Collection,
  b: CollectionBase,
  filesOf: (ids: readonly string[]) => string[]
): boolean {
  const now = new Set(k.imageIds)
  const was = new Set(b.imageIds)
  const out = new Set(filesOf(b.imageIds.filter(i => !now.has(i))))
  const fileIds = [...existing.fileIds.filter(f => !out.has(f))]
  for (const f of filesOf(k.imageIds.filter(i => !was.has(i)))) if (!fileIds.includes(f)) fileIds.push(f)
  const name = k.name !== b.name ? k.name : existing.name
  if (existing.name === name && JSON.stringify(existing.fileIds) === JSON.stringify(fileIds)) return false
  existing.name = name
  existing.fileIds = fileIds
  return true
}

/**
 * Mirrors the collections into the catalog.
 * @param c - The catalog copy (mutated).
 * @param input - What the mirror works from.
 * @param fileOf - The file id of each photo that has an entry, by photo id.
 * @returns True when a collection was added or changed.
 */
function mirrorCollections(c: Catalog, input: MirrorInput, fileOf: ReadonlyMap<string, string>): boolean {
  const { base = new Map(), keep = new Set() } = input
  let dirty = false
  /**
   * The catalog file ids of photos (those without an entry are left out).
   * @param ids - Photo ids.
   * @returns File ids.
   */
  const filesOf = (ids: readonly string[]): string[] => ids.map(i => fileOf.get(i)).filter((x): x is string => !!x)
  for (const k of input.collections) {
    if (keep.has(k.id)) continue
    const existing = c.collections.find(x => x.id === k.id)
    if (!existing) {
      if (k.catalogSynced) continue // deleted by another app since: not pushed back
      c.collections.push({ id: k.id, name: k.name, fileIds: filesOf(k.imageIds), createdAt: k.createdAt })
      dirty = true
      continue
    }
    // What RONA changed since the base: without a base, nothing (the catalog's members all stay).
    const b = base.get(k.id) ?? { name: existing.name, imageIds: k.imageIds }
    dirty = mirrorCollection(existing, k, b, filesOf) || dirty
  }
  return dirty
}

/**
 * Mirrors RONA's data into the catalog. Only photos whose `changed` is true are touched (so a stale RONA never
 * overwrites what NATA wrote since); an entry is created the first time a photo has data worth sharing. A collection
 * sends only what RONA changed since its base (renamed, members added or taken out): members RONA does not hold as
 * photos (not imported yet) are never dropped.
 * @param c - The catalog copy (mutated).
 * @param input - The project's photos and collections, and what decides what goes over.
 * @returns True when the catalog copy differs now.
 */
export function mirrorToCatalog(c: Catalog, input: MirrorInput): boolean {
  const { dirty: filesDirty, fileOf } = mirrorFiles(c, input)
  const collectionsDirty = mirrorCollections(c, input, fileOf)
  const alive = new Set([...input.collections.map(k => k.id), ...(input.keep ?? [])])
  const before = c.collections.length
  c.collections = c.collections.filter(k => alive.has(k.id) || !input.known.has(k.id))
  return filesDirty || collectionsDirty || c.collections.length !== before
}

/**
 * Adopts one photo's catalog entry: the shared fields it changed, and the source link, which always follows the catalog.
 * @param img - The photo.
 * @param e - Its catalog entry.
 * @param last - The photo signatures at the last sync.
 * @param out - The patches (mutated).
 */
function adoptImage(img: ImageRecord, e: CatalogFile, last: ReadonlyMap<string, string>, out: Adoption): void {
  // The link to the source file is never edited here: it always follows the catalog.
  const source = JSON.stringify(img.source) === JSON.stringify(e.source) ? undefined : { source: e.source }
  if (last.has(img.id) && sharedSignature(img) !== last.get(img.id)) {
    // RONA changed the marks: mirror them; only the source link is taken.
    if (source) out.images.set(img.id, source)
    return
  }
  const have = shared(img)
  const same =
    JSON.stringify([have.rating, have.colorLabel, have.flag, have.keywords]) ===
    JSON.stringify([e.rating, e.colorLabel, e.flag, e.keywords])
  if (!same)
    out.images.set(img.id, {
      rating: e.rating,
      colorLabel: e.colorLabel ?? "none",
      flag: e.flag ?? "none",
      keywords: [...e.keywords],
      ...source
    })
  else if (source) out.images.set(img.id, source)
}

/**
 * Adopts the catalog's entries into the photos.
 * @param c - The catalog.
 * @param images - The project's photos.
 * @param last - The photo signatures at the last sync.
 * @param out - The patches (mutated).
 * @returns The photo id of each catalog entry that has a photo, by file id.
 */
function adoptImages(
  c: Catalog,
  images: readonly ImageRecord[],
  last: ReadonlyMap<string, string>,
  out: Adoption
): Map<string, string> {
  const idByPath = new Map(Object.entries(c.files).map(([id, f]) => [f.path, id]))
  const imageByFile = new Map<string, string>()
  for (const img of images) {
    const fid = idByPath.get(img.relativePath)
    const e = fid ? c.files[fid] : undefined
    if (!fid || !e) continue
    imageByFile.set(fid, img.id)
    adoptImage(img, e, last, out)
  }
  return imageByFile
}

/**
 * Three-way merge of a collection both sides hold: the name and members another app changed are taken, what RONA
 * changed stays.
 * @param k - The catalog's collection.
 * @param mine - The project's collection.
 * @param inCatalog - The photo ids of the catalog's members.
 * @param mapped - Ids of the photos that have a catalog entry.
 * @param base - The collection as it was at the last sync.
 * @param out - The patches (mutated).
 */
function adoptCollection(
  k: Catalog["collections"][number],
  mine: Collection,
  inCatalog: readonly string[],
  mapped: ReadonlySet<string>,
  base: CollectionBase,
  out: Adoption
): void {
  const was = new Set(base.imageIds)
  const there = new Set(inCatalog)
  // Taken out by another app: was a member, its photo has an entry, the catalog no longer lists it.
  const gone = new Set(base.imageIds.filter(i => mapped.has(i) && !there.has(i)))
  const imageIds = mine.imageIds.filter(i => !gone.has(i))
  for (const i of inCatalog) if (!was.has(i) && !imageIds.includes(i)) imageIds.push(i)
  const name = mine.name !== base.name ? mine.name : k.name
  if (mine.name !== name || JSON.stringify(mine.imageIds) !== JSON.stringify(imageIds))
    out.collections.set(k.id, { ...mine, name, imageIds })
}

/**
 * Adopts the catalog's collections.
 * @param c - The catalog.
 * @param collections - The project's collections.
 * @param imageByFile - The photo id of each catalog entry that has a photo, by file id.
 * @param rules - Which collections RONA knows, their bases and which to leave alone.
 * @param out - The patches (mutated).
 */
function adoptCollections(
  c: Catalog,
  collections: readonly Collection[],
  imageByFile: ReadonlyMap<string, string>,
  rules: { known: ReadonlySet<string>; base: ReadonlyMap<string, CollectionBase>; keep: ReadonlySet<string> },
  out: Adoption
): void {
  const mapped = new Set(imageByFile.values())
  for (const k of c.collections) {
    if (rules.keep.has(k.id)) continue
    const inCatalog = k.fileIds.map(f => imageByFile.get(f)).filter((x): x is string => !!x)
    const mine = collections.find(x => x.id === k.id)
    if (!mine) {
      if (!rules.known.has(k.id))
        out.added.push({
          id: k.id,
          name: k.name,
          imageIds: inCatalog,
          createdAt: k.createdAt,
          catalogSynced: true
        })
      continue
    }
    const b = rules.base.get(k.id) ?? { name: mine.name, imageIds: mine.imageIds }
    adoptCollection(k, mine, inCatalog, mapped, b, out)
  }
}

/**
 * Catalog first, at every sync: a photo RONA has not changed since the last sync (or has not seen yet, as after
 * importing a fresh folder) follows the catalog, so the app's defaults never overwrite an entry written by another
 * app. A collection is merged three ways against its base: the name and members another app changed are taken, what
 * RONA changed stays; a member whose photo is not imported yet is simply not shown until it is. A collection synced
 * before and now gone from the catalog was deleted by another app.
 * @param c - The catalog.
 * @param images - The project's photos.
 * @param collections - The project's collections.
 * @param last - The photo signatures at the last sync.
 * @param known - Ids of collections RONA has seen in the catalog (a deleted one is not brought back).
 * @param base - Each collection as it was at the last sync.
 * @param keep - Collection ids to leave alone this time (RONA's copy is older than the project's).
 * @returns The patches to apply to the project.
 */
export function adoptFromCatalog(
  c: Catalog,
  images: readonly ImageRecord[],
  collections: readonly Collection[],
  last: ReadonlyMap<string, string>,
  known: ReadonlySet<string>,
  base: ReadonlyMap<string, CollectionBase> = new Map(),
  keep: ReadonlySet<string> = new Set()
): Adoption {
  const out: Adoption = { images: new Map(), collections: new Map(), added: [], removed: [] }
  const imageByFile = adoptImages(c, images, last, out)
  adoptCollections(c, collections, imageByFile, { known, base, keep }, out)
  const inCatalog = new Set(c.collections.map(k => k.id))
  for (const k of collections)
    if (k.catalogSynced && known.has(k.id) && !inCatalog.has(k.id) && !keep.has(k.id)) out.removed.push(k.id)
  return out
}
