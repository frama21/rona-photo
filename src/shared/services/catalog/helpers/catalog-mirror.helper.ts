import type { Catalog, CatalogFile } from "@/shared/entities/catalog"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { Collection } from "@/shared/entities/project-db"
import { CATALOG_COLORS as COLORS } from "../constants/catalog-file.constant"
import type { Adoption, FileInfo } from "../types/catalog-file.types"
import { uuid } from "@/shared/helpers/uuid.helper"

/**
 * The shared fields of a photo as the catalog stores them ("none" is null there).
 * @param img - The photo.
 * @returns The rating, label, flag and keywords.
 */
function shared(img: ImageRecord): Pick<CatalogFile, "rating" | "colorLabel" | "flag" | "keywords"> {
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
 * Mirrors RONA's data into the catalog. Only photos whose `changed` is true are touched (so a stale RONA never
 * overwrites what NATA wrote since); an entry is created the first time a photo has data worth sharing.
 * @param c - The catalog copy (mutated).
 * @param images - The project's photos.
 * @param collections - The project's collections.
 * @param changed - Whether a photo's/collection's data changed since the last sync, by id.
 * @param info - Fingerprint data for photos that need a new entry, by relative path.
 * @param known - Ids of collections RONA has seen in the catalog (only those can be deleted by RONA).
 * @returns True when the catalog copy differs now.
 */
export function mirrorToCatalog(
  c: Catalog,
  images: ImageRecord[],
  collections: Collection[],
  changed: (id: string) => boolean,
  info: ReadonlyMap<string, FileInfo>,
  known: ReadonlySet<string>
): boolean {
  let dirty = false
  const idByPath = new Map(Object.entries(c.files).map(([id, f]) => [f.path, id]))
  const inCollection = new Set(collections.flatMap(k => k.imageIds))
  const fileOf = new Map<string, string>()
  for (const img of images) {
    if (img.enhanced) continue
    const s = shared(img)
    let fid = idByPath.get(img.relativePath)
    const e = fid ? c.files[fid] : undefined
    if (e && fid) {
      if (
        changed(img.id) &&
        JSON.stringify([e.rating, e.colorLabel, e.flag, e.keywords]) !== JSON.stringify(Object.values(s))
      ) {
        Object.assign(e, s, { keywords: [...s.keywords] })
        dirty = true
      }
    } else if (hasSharedData(img) || inCollection.has(img.id)) {
      const fi = info.get(img.relativePath)
      if (!fi) continue
      fid = uuid()
      c.files[fid] = { path: img.relativePath, ...fi, ...s, keywords: [...s.keywords] }
      dirty = true
    }
    if (fid) fileOf.set(img.id, fid)
  }
  const mine = new Set(fileOf.values())
  for (const k of collections) {
    const existing = c.collections.find(x => x.id === k.id)
    if (existing && !changed(k.id)) continue
    if (!existing && k.catalogSynced) continue // deleted by another app since: not pushed back
    const kept = existing ? existing.fileIds.filter(f => !mine.has(f)) : []
    const fileIds = [...k.imageIds.map(i => fileOf.get(i)).filter((x): x is string => !!x), ...kept]
    if (!existing) {
      c.collections.push({ id: k.id, name: k.name, fileIds, createdAt: k.createdAt })
      dirty = true
    } else if (
      existing.name !== k.name ||
      JSON.stringify([...existing.fileIds].sort()) !== JSON.stringify([...fileIds].sort())
    ) {
      existing.name = k.name
      existing.fileIds = fileIds
      dirty = true
    }
  }
  const alive = new Set(collections.map(k => k.id))
  const before = c.collections.length
  c.collections = c.collections.filter(k => alive.has(k.id) || !known.has(k.id))
  return dirty || c.collections.length !== before
}

/**
 * Catalog first, at every sync: a photo or collection RONA has not changed since the last sync (or has not seen yet,
 * as after importing a fresh folder) follows the catalog, so the app's defaults never overwrite an entry written by
 * another app. Only what RONA itself changed is mirrored afterwards.
 * @param c - The catalog.
 * @param images - The project's photos.
 * @param collections - The project's collections.
 * @param last - The signatures at the last sync, by photo or collection id.
 * @param known - Ids of collections RONA has seen in the catalog (a deleted one is not brought back).
 * @returns The patches to apply to the project.
 */
export function adoptFromCatalog(
  c: Catalog,
  images: readonly ImageRecord[],
  collections: readonly Collection[],
  last: ReadonlyMap<string, string>,
  known: ReadonlySet<string>
): Adoption {
  const out: Adoption = { images: new Map(), collections: new Map(), added: [] }
  const idByPath = new Map(Object.entries(c.files).map(([id, f]) => [f.path, id]))
  const imageByFile = new Map<string, string>()
  for (const img of images) {
    const fid = idByPath.get(img.relativePath)
    const e = fid ? c.files[fid] : undefined
    if (!fid || !e) continue
    imageByFile.set(fid, img.id)
    if (last.has(img.id) && sharedSignature(img) !== last.get(img.id)) continue // RONA changed it: mirror
    const have = shared(img)
    const same =
      JSON.stringify([have.rating, have.colorLabel, have.flag, have.keywords]) ===
      JSON.stringify([e.rating, e.colorLabel, e.flag, e.keywords])
    if (!same)
      out.images.set(img.id, {
        rating: e.rating,
        colorLabel: e.colorLabel ?? "none",
        flag: e.flag ?? "none",
        keywords: [...e.keywords]
      })
  }
  for (const k of c.collections) {
    const imageIds = k.fileIds.map(f => imageByFile.get(f)).filter((x): x is string => !!x)
    const mine = collections.find(x => x.id === k.id)
    if (!mine) {
      if (!known.has(k.id)) out.added.push({ id: k.id, name: k.name, imageIds, createdAt: k.createdAt })
    } else if (!last.has(k.id) || collectionSignature(mine) === last.get(k.id)) {
      if (mine.name !== k.name || JSON.stringify(mine.imageIds) !== JSON.stringify(imageIds))
        out.collections.set(k.id, { ...mine, name: k.name, imageIds })
    }
  }
  return out
}
