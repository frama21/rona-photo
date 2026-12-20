import { CATALOG_LABELS, CATALOG_SCHEMA_VERSION, CATALOG_SHARED_FIELDS, CATALOG_WRITERS } from "../constants"
import { isHexColor } from "../../label-color"
import type { Catalog, CatalogFile, CatalogStatus } from "../types"

/**
 * Whether a value is a plain object.
 * @param v - Any value.
 * @returns True for a non-null, non-array object.
 */
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)
/**
 * Whether a value is an integer of at least `min`.
 * @param v - Any value.
 * @param min - The lowest allowed value.
 * @returns True for an integer >= min.
 */
const isInt = (v: unknown, min = 0) => Number.isInteger(v) && (v as number) >= min
/**
 * Whether a value is a string.
 * @param v - Any value.
 * @returns True for a string.
 */
const isStr = (v: unknown) => typeof v === "string"
/**
 * Deep equality by JSON text (the catalogue is plain JSON).
 * @param a - One value.
 * @param b - The other value.
 * @returns True when both serialise the same.
 */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Whether a `source` link has the shape of the contract (E3-5): path, non-empty fp and app.
 * @param s - The parsed value.
 * @returns True when valid.
 */
const sourceOk = (s: unknown): boolean =>
  isObj(s) &&
  isStr(s.path) &&
  isStr(s.fp) &&
  (s.fp as string).length > 0 &&
  isStr(s.app) &&
  (s.app as string).length > 0

/**
 * Whether one file entry has the shape of the contract.
 * @param f - The parsed entry.
 * @returns True when every field is valid.
 */
function fileOk(f: unknown): boolean {
  if (!isObj(f)) return false
  return (
    isStr(f.path) &&
    isInt(f.size) &&
    typeof f.mtime === "number" &&
    f.mtime >= 0 &&
    isStr(f.fp) &&
    (f.fp as string).length > 0 &&
    isInt(f.rating) &&
    (f.rating as number) <= 5 &&
    (f.colorLabel === null || CATALOG_LABELS.includes(f.colorLabel as never) || isHexColor(f.colorLabel)) &&
    (f.flag === null || f.flag === "pick" || f.flag === "reject") &&
    Array.isArray(f.keywords) &&
    f.keywords.every(isStr) &&
    (f.missing === undefined || typeof f.missing === "boolean") &&
    (f.source === undefined || sourceOk(f.source))
  )
}

/**
 * The status of a catalogue file from its text. Unknown keys at the top level and in `ext` do not make it invalid.
 * @param text - The content of `.creative-suite.json`.
 * @returns "valid" (read and write), "readonly" (a newer schema: never write) or "corrupt" (do not overwrite).
 */
export function catalogStatus(text: string): CatalogStatus {
  let c: unknown
  try {
    c = JSON.parse(text)
  } catch {
    return "corrupt"
  }
  if (!isObj(c) || c.app !== "creative-suite" || !isInt(c.schemaVersion, 1)) return "corrupt"
  if ((c.schemaVersion as number) > CATALOG_SCHEMA_VERSION) return "readonly"
  const w = c.writer
  const ok =
    isInt(c.revision) &&
    isStr(c.updatedAt) &&
    isObj(w) &&
    CATALOG_WRITERS.includes(w.app as string) &&
    isStr(w.version) &&
    isObj(c.files) &&
    Object.values(c.files).every(fileOk) &&
    Array.isArray(c.collections) &&
    c.collections.every(
      k =>
        isObj(k) &&
        isStr(k.id) &&
        isStr(k.name) &&
        isStr(k.createdAt) &&
        Array.isArray(k.fileIds) &&
        k.fileIds.every(isStr)
    ) &&
    isObj(c.ext)
  return ok ? "valid" : "corrupt"
}

/**
 * Merges one file present in my catalogue: my changed fields win over disk's.
 * @param b - The file as I read it (undefined when it is new to me).
 * @param m - The file with my changes.
 * @param d - The file now on disk (undefined when it is new there).
 * @returns The file to write.
 */
function mergeFile(b: CatalogFile | undefined, m: CatalogFile, d: CatalogFile | undefined): CatalogFile {
  if (!b || !d) return m
  const out = { ...d } as Record<string, unknown>
  for (const k of CATALOG_SHARED_FIELDS) {
    if (same(m[k], b[k])) continue
    if (m[k] === undefined) delete out[k]
    else out[k] = m[k]
  }
  return out as unknown as CatalogFile
}

/**
 * Three-way merge of the files: disk's files, with my changes on top and my deletions applied when disk kept the file
 * as it was.
 * @param base - The catalogue as I read it.
 * @param mine - The catalogue with my changes.
 * @param disk - The catalogue now on disk.
 * @returns The merged files.
 */
function mergeFiles(base: Catalog, mine: Catalog, disk: Catalog): Catalog["files"] {
  const files: Catalog["files"] = { ...disk.files }
  for (const id of new Set([...Object.keys(base.files), ...Object.keys(mine.files)])) {
    const b = base.files[id]
    const m = mine.files[id]
    const d = disk.files[id]
    if (m) files[id] = mergeFile(b, m, d)
    else if (b && d && same(b, d)) delete files[id]
  }
  return files
}

/**
 * Three-way merge of the collections: disk's, with my changed ones on top and my deletions applied when disk kept the
 * collection as it was.
 * @param base - The catalogue as I read it.
 * @param mine - The catalogue with my changes.
 * @param disk - The catalogue now on disk.
 * @returns The merged collections.
 */
function mergeCollections(base: Catalog, mine: Catalog, disk: Catalog): Catalog["collections"] {
  const cols = new Map(disk.collections.map(k => [k.id, k]))
  const baseCols = new Map(base.collections.map(k => [k.id, k]))
  for (const k of mine.collections) if (!same(k, baseCols.get(k.id))) cols.set(k.id, k)
  for (const k of base.collections) {
    if (!mine.collections.some(x => x.id === k.id) && same(k, cols.get(k.id))) cols.delete(k.id)
  }
  return [...cols.values()]
}

/**
 * Three-way merge before a write: my changes (mine against base, what I read) win per field; fields I did not change
 * come from disk. A file or collection I deleted stays deleted when disk did not change it. The result has
 * revision = disk.revision + 1, `schemaVersion` of this app (a v1 catalogue I rewrite becomes v2: an older build then
 * reads it as read-only instead of choking on a hex label), and disk's `ext` overwritten by my keys.
 * ponytail: per field, not per keyword; two apps adding different keywords to one file, the last wins.
 * @param base - The catalogue as I read it.
 * @param mine - The catalogue with my changes.
 * @param disk - The catalogue now on disk.
 * @returns The merged catalogue to write.
 */
export function mergeCatalog(base: Catalog, mine: Catalog, disk: Catalog): Catalog {
  return {
    ...disk,
    schemaVersion: CATALOG_SCHEMA_VERSION,
    revision: disk.revision + 1,
    updatedAt: mine.updatedAt,
    writer: mine.writer,
    files: mergeFiles(base, mine, disk),
    collections: mergeCollections(base, mine, disk),
    ext: { ...disk.ext, ...mine.ext }
  }
}
