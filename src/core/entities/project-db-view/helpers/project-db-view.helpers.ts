import { isHexColor } from "@/core/entities/label-color"
import { DB_LABELS, KNOWN_DB_VERSION } from "../constants"
import type { DbApp, DbLabel, Obj, ProjectDbResult, ProjectDbView, ViewFile, ViewFolder } from "../types"

/**
 * Whether a value is a plain object.
 * @param v - Any value.
 * @returns True for a non-null, non-array object.
 */
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v)

/**
 * Whether a value is a string.
 * @param v - Any value.
 * @returns True for a string.
 */
const str = (v: unknown): v is string => typeof v === "string"

/**
 * The unusable result.
 * @returns A fresh `corrupt` result.
 */
const corrupt = (): ProjectDbResult => ({ status: "corrupt" })

/**
 * Folders with an id and a name; anything else is skipped.
 * @param v - The stored folder list.
 * @param withParent - Keep `parentId` (KALA).
 * @returns The folders.
 */
function folderList(v: unknown, withParent: boolean): ViewFolder[] {
  const out: ViewFolder[] = []
  for (const f of Array.isArray(v) ? v : []) {
    if (!isObj(f) || !str(f.id) || !str(f.name)) continue
    out.push(
      withParent && str(f.parentId) ? { id: f.id, name: f.name, parentId: f.parentId } : { id: f.id, name: f.name }
    )
  }
  return out
}

/**
 * Reads a NATA database.
 * @param d - The parsed JSON object.
 * @returns The status and view.
 */
function nata(d: Obj): ProjectDbResult {
  if (!str(d.version)) return corrupt()
  const major = Number.parseInt(d.version, 10)
  const newer = major > KNOWN_DB_VERSION.nata
  if (!newer && major !== KNOWN_DB_VERSION.nata) return corrupt() // 1.x or unreadable: NATA starts over
  if (!Array.isArray(d.folders) || !isObj(d.sortedPhotos) || !Array.isArray(d.operations))
    return newer ? { status: "readonly" } : corrupt()
  // `sortedPhotos` keys are file names from the user's folder: they only become values here, never keys of a map.
  const files: ViewFile[] = Object.entries(d.sortedPhotos).flatMap(([path, folder]) =>
    str(folder) ? [{ path, folder }] : []
  )
  return {
    status: newer ? "readonly" : "valid",
    view: { app: "nata", version: d.version, folders: folderList(d.folders, false), files }
  }
}

/**
 * One photo of a RONA database as a neutral file entry.
 * @param i - The image entry.
 * @returns The file, or null when it has no usable path.
 */
function ronaFile(i: unknown): ViewFile | null {
  if (!isObj(i) || !str(i.relativePath)) return null
  const f: ViewFile = { path: i.relativePath }
  if (typeof i.rating === "number" && i.rating >= 1 && i.rating <= 5 && Number.isInteger(i.rating))
    f.rating = i.rating as 1
  // A preset or a canonical hex; anything else (uppercase, 3 digits, alpha, text) is dropped and the file stays valid.
  if (str(i.colorLabel) && (DB_LABELS.includes(i.colorLabel as never) || isHexColor(i.colorLabel)))
    f.colorLabel = i.colorLabel as DbLabel
  if (i.flag === "pick" || i.flag === "reject") f.flag = i.flag
  if (Array.isArray(i.keywords) && i.keywords.some(str)) f.keywords = i.keywords.filter(str)
  if (i.missing === true) f.missing = true
  return f
}

/**
 * The schema version of a RONA database (1 when it has none or a bad one).
 * @param d - The parsed JSON object.
 * @returns A whole number of at least 1.
 */
function ronaSchemaVersion(d: Obj): number {
  const v = d.schemaVersion
  return typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : 1
}

/**
 * Reads a RONA database.
 * @param d - The parsed JSON object.
 * @returns The status and view.
 */
function rona(d: Obj): ProjectDbResult {
  const sv = ronaSchemaVersion(d)
  const newer = sv > KNOWN_DB_VERSION.rona
  if (!str(d.version) || !Array.isArray(d.images) || !isObj(d.settings))
    return newer ? { status: "readonly" } : corrupt()
  const files: ViewFile[] = []
  for (const i of d.images) {
    const f = ronaFile(i)
    if (f) files.push(f)
  }
  const view: ProjectDbView = { app: "rona", version: String(sv), folders: [], files }
  if (str(d.name)) view.name = d.name
  return { status: newer ? "readonly" : "valid", view }
}

/**
 * Reads a KALA database.
 * @param d - The parsed JSON object.
 * @returns The status and view.
 */
function kala(d: Obj): ProjectDbResult {
  const sv = d.schemaVersion
  if (typeof sv !== "number" || !Number.isInteger(sv) || sv < 1) return corrupt()
  if (!Array.isArray(d.assets)) return sv > KNOWN_DB_VERSION.kala ? { status: "readonly" } : corrupt()
  const files: ViewFile[] = []
  for (const a of d.assets) {
    if (!isObj(a) || !str(a.path)) continue
    files.push(str(a.folderId) ? { path: a.path, folder: a.folderId } : { path: a.path })
  }
  const view: ProjectDbView = { app: "kala", version: String(sv), folders: folderList(d.folders, true), files }
  if (isObj(d.project) && str(d.project.name)) view.name = d.project.name
  return { status: sv > KNOWN_DB_VERSION.kala ? "readonly" : "valid", view }
}

/**
 * Reads another app's project database text into a neutral view. Read only: it never writes, locks or changes a
 * database, ignores unknown keys, and never throws.
 * @param app - Whose database the text is.
 * @param text - The file's text.
 * @returns The status and, when readable, the view.
 */
export function readProjectDb(app: DbApp, text: string): ProjectDbResult {
  try {
    const d: unknown = JSON.parse(text)
    if (!isObj(d)) return corrupt()
    if (app === "nata") return nata(d)
    return app === "rona" ? rona(d) : kala(d)
  } catch {
    return corrupt()
  }
}
