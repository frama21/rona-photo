/**
 * Reads and writes the shared catalog `.creative-suite.json` in a project folder (design-system/foundations/
 * Katalog.mdx, "Aturan tulis", ADR-0045). A write re-reads the file, merges, writes `revision + 1` and keeps the
 * previous valid file as `.creative-suite.json.bak`. A readonly or corrupt catalog is never written.
 */
import { APP_VERSION } from "@/app/config/app.config"
import { CATALOG_SCHEMA_VERSION, catalogStatus, mergeCatalog, type Catalog } from "@/shared/entities/catalog"
import type { CatalogRead, CatalogWrite } from "../types/catalog-file.types"
import { CATALOG_BACKUP_FILENAME, CATALOG_FILENAME } from "../constants/catalog-file.constant"

/**
 * Who writes the catalog.
 * @returns RONA and its version.
 */
const writer = (): Catalog["writer"] => ({ app: "rona-photo", version: APP_VERSION })

/**
 * A catalog with nothing in it, for the first write.
 * @returns The empty catalog.
 */
const emptyCatalog = (): Catalog => ({
  app: "creative-suite",
  schemaVersion: CATALOG_SCHEMA_VERSION,
  revision: 0,
  updatedAt: new Date(0).toISOString(),
  writer: writer(),
  files: {},
  collections: [],
  ext: {}
})

/**
 * Reads the catalog of a project folder.
 * @param root - The project folder.
 * @returns `none` without a file, otherwise its status; the content for `valid` and `readonly`.
 */
export async function readCatalog(root: FileSystemDirectoryHandle): Promise<CatalogRead> {
  let text: string
  try {
    text = await (await (await root.getFileHandle(CATALOG_FILENAME)).getFile()).text()
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotFoundError")
      return { status: "none", catalog: null, text: null }
    throw err
  }
  const status = catalogStatus(text)
  return { status, catalog: status === "corrupt" ? null : (JSON.parse(text) as Catalog), text }
}

/**
 * Writes a text file in the folder (the browser swaps it in on close, so a failed write keeps the old one).
 * @param root - The folder.
 * @param name - The file name.
 * @param text - The content.
 */
async function writeText(root: FileSystemDirectoryHandle, name: string, text: string): Promise<void> {
  const writable = await (await root.getFileHandle(name, { create: true })).createWritable()
  await writable.write(text)
  await writable.close()
}

// One write at a time: two quick saves must not interleave read-merge-write.
let chain: Promise<unknown> = Promise.resolve()

/**
 * Changes the catalog: reads it, applies `mutate` to a copy, re-reads, merges (what I changed wins per field) and
 * writes it with `revision + 1` and a `.bak` of the previous valid file. Creates the file when absent.
 * @param root - The project folder.
 * @param mutate - Changes the copy it is given and returns whether it changed anything.
 * @returns `written`, `unchanged`, or why it was left alone (`readonly`, `corrupt`).
 */
export function updateCatalog(
  root: FileSystemDirectoryHandle,
  mutate: (catalog: Catalog) => boolean
): Promise<CatalogWrite> {
  /**
   * One read-merge-write round.
   * @returns What happened.
   */
  const run = async (): Promise<CatalogWrite> => {
    const first = await readCatalog(root)
    if (first.status === "readonly" || first.status === "corrupt") return first.status
    const base = first.catalog ?? emptyCatalog()
    const mine = structuredClone(base)
    if (!mutate(mine)) return "unchanged"
    const again = await readCatalog(root)
    if (again.status === "readonly" || again.status === "corrupt") return again.status
    const merged = mergeCatalog(base, mine, again.catalog ?? emptyCatalog())
    merged.updatedAt = new Date().toISOString()
    merged.writer = writer()
    if (again.text !== null) await writeText(root, CATALOG_BACKUP_FILENAME, again.text)
    await writeText(root, CATALOG_FILENAME, JSON.stringify(merged, null, 2) + "\n")
    return "written"
  }
  const result = chain.then(run, run)
  chain = result.catch(() => undefined)
  return result
}
