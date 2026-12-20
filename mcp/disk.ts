// Tool support without a tab (Mcp.mdx, "Tanpa tab"): read a project folder directly, and write marks to the shared
// catalog `.creative-suite.json` under the catalog's write rules (Katalog.mdx): re-read, three-way merge, `revision + 1`,
// a `.bak` of the previous file, `writer.app` = rona-photo, every entry validated before it is written.
import { randomUUID } from "node:crypto"
import { appendFile, readdir, readFile, rename, stat, writeFile } from "node:fs/promises"
import { isAbsolute, join, resolve, sep } from "node:path"
import {
  CATALOG_SCHEMA_VERSION,
  catalogStatus,
  fingerprint,
  mergeCatalog,
  type Catalog,
  type CatalogFile
} from "../src/core/entities/catalog/index.ts"
import {
  MCP_LOG_FILENAME,
  MCP_LOG_MAX_LINES,
  compactParams,
  isMcpLabel,
  type McpPhotoLike,
  type McpSetMarksParams
} from "../src/core/entities/mcp-bridge/index.ts"
import { IMPORTABLE_EXTENSIONS } from "../src/core/codecs/decode/constants/formats.constants.ts"
import { BridgeError } from "./bridge.ts"
import { VERSION } from "./version.ts"

/** The app's catalog limit (MAX_CATALOG_SIZE): a folder scan stops here, like an import. */
const MAX_SCAN = 10_000
const DB_FILE = ".rona-db.json"
const CATALOG_FILE = ".creative-suite.json"
const CATALOG_BAK = ".creative-suite.json.bak"

/** A photo as the project database holds it, read defensively (the file is untrusted input). */
export interface DiskPhoto extends McpPhotoLike {
  processed: boolean
}

export interface DiskProject {
  root: string
  id: string
  name: string
  photos: DiskPhoto[]
  /** `db`: read from `.rona-db.json`; `disk-scan`: the folder was never opened in RONA, so its images were scanned. */
  source: "db" | "disk-scan"
  catalog: { status: "none" | "valid" | "readonly" | "corrupt"; data: Catalog | null; text: string | null }
}

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback)
/** A label from the untrusted database: a preset or a canonical hex, else "none". */
const labelOf = (v: unknown): string => (isMcpLabel(v) ? v : "none")
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined)
const obj = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}

/**
 * The folder a tool names, checked: an absolute path to an existing directory.
 * @param projectPath - The `project_path` parameter.
 * @returns The resolved path.
 */
export async function projectRoot(projectPath: string): Promise<string> {
  if (!isAbsolute(projectPath)) throw new BridgeError("INVALID", "project_path must be an absolute path")
  const root = resolve(projectPath)
  const s = await stat(root).catch(() => null)
  if (!s?.isDirectory()) throw new BridgeError("NOT_FOUND", `Not a folder: ${root}`)
  return root
}

/**
 * Reads the shared catalog of a folder.
 * @param root - The project folder.
 * @returns Its status, content and text.
 */
async function readCatalog(root: string): Promise<DiskProject["catalog"]> {
  let text: string
  try {
    text = await readFile(join(root, CATALOG_FILE), "utf8")
  } catch {
    return { status: "none", data: null, text: null }
  }
  const status = catalogStatus(text)
  return { status, data: status === "corrupt" ? null : (JSON.parse(text) as Catalog), text }
}

/**
 * Reads a project folder: its database and its catalog (the catalog's marks win, as in the app).
 * @param projectPath - Absolute path of the project folder.
 * @returns The project, with every photo.
 */
export async function readProject(projectPath: string): Promise<DiskProject> {
  const root = await projectRoot(projectPath)
  let db: Record<string, unknown> | null = null
  try {
    db = obj(JSON.parse(await readFile(join(root, DB_FILE), "utf8")))
  } catch {
    db = null
  }
  const catalog = await readCatalog(root)
  const byPath = new Map(Object.values(catalog.data?.files ?? {}).map(f => [f.path, f]))
  if (!db || !Array.isArray(db.images)) return scanProject(root, catalog, byPath)
  const photos = (db.images as unknown[]).map((raw): DiskPhoto => {
    const i = obj(raw)
    const e = obj(i.exif)
    const d = obj(i.dimensions)
    const path = str(i.relativePath)
    const entry = byPath.get(path)
    const kw = Array.isArray(i.keywords) ? i.keywords.filter((k): k is string => typeof k === "string") : []
    return {
      id: str(i.id),
      fileName: str(i.fileName, path.split("/").at(-1)),
      relativePath: path,
      rating: entry?.rating ?? num(i.rating) ?? 0,
      colorLabel: entry ? (entry.colorLabel ?? "none") : labelOf(i.colorLabel),
      flag: entry ? (entry.flag ?? "none") : str(i.flag, "none"),
      keywords: entry ? [...entry.keywords] : kw,
      dimensions: { width: num(d.width) ?? 0, height: num(d.height) ?? 0 },
      captureDate: str(i.captureDate),
      exif: {
        camera: str(e.camera) || undefined,
        lens: str(e.lens) || undefined,
        iso: num(e.iso),
        aperture: num(e.aperture),
        shutter: num(e.shutter),
        focalLength: num(e.focalLength)
      },
      source: entry?.source,
      missing: i.missing === true,
      processed: i.processed === true
    }
  })
  return { root, id: str(db.id), name: str(db.name, root.split(sep).at(-1)), photos, source: "db", catalog }
}

/**
 * A folder RONA never opened: its importable images (the app's extensions, subfolders, dot-names skipped, at most
 * `MAX_SCAN`), with marks from the shared catalog joined by path. No EXIF or edits (reduced info).
 * @param root - The project folder.
 * @param catalog - Its catalog.
 * @param byPath - Catalog entries by path.
 * @returns The project.
 */
async function scanProject(
  root: string,
  catalog: DiskProject["catalog"],
  byPath: Map<string, CatalogFile>
): Promise<DiskProject> {
  const photos: DiskPhoto[] = []
  /** Walks one folder. */
  const walk = async (rel: string): Promise<void> => {
    const entries = (await readdir(join(root, rel), { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name)
    )
    for (const e of entries) {
      if (photos.length >= MAX_SCAN) return
      if (e.name.startsWith(".")) continue
      const path = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) await walk(path)
      else if (e.isFile() && IMPORTABLE_EXTENSIONS.has(e.name.slice(e.name.lastIndexOf(".") + 1).toLowerCase())) {
        const c = byPath.get(path)
        photos.push({
          id: path,
          fileName: e.name,
          relativePath: path,
          rating: c?.rating ?? 0,
          colorLabel: c?.colorLabel ?? "none",
          flag: c?.flag ?? "none",
          keywords: c ? [...c.keywords] : [],
          dimensions: { width: 0, height: 0 },
          captureDate: "",
          exif: {},
          source: c?.source,
          processed: false
        })
      }
    }
  }
  await walk("")
  return { root, id: "", name: root.split(sep).at(-1) ?? root, photos, source: "disk-scan", catalog }
}

/**
 * The catalog entry fields of a photo's file (size, modified time, fingerprint), for a photo with no entry yet.
 * @param root - The project folder.
 * @param path - The photo's relative path.
 * @returns The fields, or null when the file is not there.
 */
async function fileInfo(root: string, path: string): Promise<Pick<CatalogFile, "size" | "mtime" | "fp"> | null> {
  const full = resolve(root, path)
  if (!full.startsWith(root + sep)) return null // a path out of the folder is never read
  try {
    const s = await stat(full)
    const { openAsBlob } = await import("node:fs")
    return { size: s.size, mtime: s.mtimeMs, fp: await fingerprint(await openAsBlob(full)) }
  } catch {
    return null
  }
}

/**
 * Writes a file so a reader never sees half of it: a temp file in the same folder, then a rename.
 * @param file - The target path.
 * @param text - The content.
 */
async function atomicWrite(file: string, text: string): Promise<void> {
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, text)
  await rename(tmp, file)
}

/** One catalog write at a time (the tools run in one process). */
let chain: Promise<unknown> = Promise.resolve()

/**
 * An empty catalog, the base for a project that has none yet.
 * @returns A valid catalog without files.
 */
function emptyCatalog(): Catalog {
  return {
    app: "creative-suite",
    schemaVersion: CATALOG_SCHEMA_VERSION,
    revision: 0,
    updatedAt: new Date(0).toISOString(),
    writer: { app: "rona-photo", version: VERSION },
    files: {},
    collections: [],
    ext: {}
  }
}

/**
 * Refuses to write when the catalog on disk is read-only or corrupt.
 * @param status - The catalog status as read.
 * @param verb - `is` for the first read, `became` for the re-read just before the write.
 * @throws BridgeError `FAILED` when the catalog cannot take a write.
 */
function assertWritable(status: string, verb: "is" | "became"): void {
  if (status === "readonly" || status === "corrupt")
    throw new BridgeError("FAILED", `The shared catalog ${verb} ${status}: marks are not written to it`)
}

/**
 * Finds the catalog entry of a photo, or creates it when the file exists.
 * @param mine - The working copy of the catalog (an entry is added to it).
 * @param root - The project folder.
 * @param relativePath - The photo's path in the project.
 * @returns The entry, or `null` when the photo has no entry and its file is missing.
 */
async function entryFor(mine: Catalog, root: string, relativePath: string): Promise<CatalogFile | null> {
  const found = Object.values(mine.files).find(f => f.path === relativePath)
  if (found) return found
  const info = await fileInfo(root, relativePath)
  if (!info) return null
  const entry: CatalogFile = { path: relativePath, ...info, rating: 0, colorLabel: null, flag: null, keywords: [] }
  mine.files[randomUUID()] = entry
  return entry
}

/**
 * Applies the marks of a call to one catalog entry.
 * @param entry - The entry to change.
 * @param p - The marks (rating, label, flag, keywords).
 */
function applyMarks(entry: CatalogFile, p: McpSetMarksParams): void {
  if (p.rating !== undefined) entry.rating = p.rating
  if (p.label !== undefined) entry.colorLabel = p.label === "none" ? null : p.label
  if (p.flag !== undefined) entry.flag = p.flag === "none" ? null : p.flag
  for (const k of p.addKeywords) if (!entry.keywords.includes(k)) entry.keywords.push(k)
  entry.keywords = entry.keywords.filter(k => !p.removeKeywords.includes(k))
}

/**
 * Merges the working copy with what is on disk now and writes the catalog (after a backup of the old text).
 * @param root - The project folder.
 * @param base - The catalog as first read.
 * @param mine - The working copy with the new marks.
 */
async function commitCatalog(root: string, base: Catalog, mine: Catalog): Promise<void> {
  const again = await readCatalog(root)
  assertWritable(again.status, "became")
  const merged = mergeCatalog(base, mine, again.data ?? base)
  merged.updatedAt = new Date().toISOString()
  merged.writer = { app: "rona-photo", version: VERSION }
  const text = JSON.stringify(merged, null, 2) + "\n"
  // Every entry is checked before the file is touched: a bad one never reaches the disk.
  if (catalogStatus(text) !== "valid")
    throw new BridgeError("FAILED", "The new catalog did not pass validation; nothing was written")
  if (again.text !== null) await atomicWrite(join(root, CATALOG_BAK), again.text)
  await atomicWrite(join(root, CATALOG_FILE), text)
}

/**
 * Sets marks on photos of a folder in the shared catalog (no tab needed).
 * @param project - The project as read.
 * @param photos - The photos to change.
 * @param p - The marks (rating, label, flag, keywords).
 * @returns How many catalog entries changed, and photos that could not get an entry (file missing).
 */
export function writeMarks(
  project: DiskProject,
  photos: DiskPhoto[],
  p: McpSetMarksParams
): Promise<{ changed: number; skipped: string[] }> {
  const run = async () => {
    const { root } = project
    assertWritable(project.catalog.status, "is")
    const base: Catalog = project.catalog.data ?? emptyCatalog()
    const mine = structuredClone(base)
    const skipped: string[] = []
    let changed = 0
    for (const photo of photos) {
      const entry = await entryFor(mine, root, photo.relativePath)
      if (!entry) {
        skipped.push(photo.relativePath)
        continue
      }
      applyMarks(entry, p)
      changed++
    }
    if (changed > 0) await commitCatalog(root, base, mine)
    return { changed, skipped }
  }
  const result = chain.then(run, run)
  chain = result.catch(() => undefined)
  return result
}

/**
 * Appends one line to the project's audit log and cuts the file to the last 1000 lines.
 * @param root - The project folder.
 * @param entry - What was done.
 */
export async function auditDisk(
  root: string,
  entry: { tool: string; params: Record<string, unknown>; ok: boolean; text: string }
): Promise<void> {
  const file = join(root, MCP_LOG_FILENAME)
  const line = JSON.stringify({
    at: new Date().toISOString(),
    tool: entry.tool,
    params: compactParams(entry.params),
    ok: entry.ok,
    ...(entry.ok ? { summary: entry.text } : { error: entry.text })
  })
  const old = await readFile(file, "utf8").catch(() => "")
  const lines = old.split("\n").filter(Boolean)
  if (lines.length >= MCP_LOG_MAX_LINES)
    await atomicWrite(file, lines.concat(line).slice(-MCP_LOG_MAX_LINES).join("\n") + "\n")
  else await appendFile(file, line + "\n")
}
