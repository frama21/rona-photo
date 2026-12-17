/**
 * E5-1 contract: the shared project folder made by the three apps (design-system/lib/suite-fixture) is opened through
 * RONA's catalog path (match on open, catalog first, import of unknown files, one catalog write) and must match
 * expect.json. The fixture is copied to a temp folder first and never written.
 */
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import "@/test/node-env"
import { afterAll, beforeAll, describe, expect, it } from "bun:test"
import type { Catalog } from "@/core/entities/catalog"
import type { ImageRecord } from "@/core/entities/image-record"
import type { Collection } from "@/core/entities/project-db"
import { readProjectDb } from "@/core/entities/project-db-view"
import { reconcileCatalog } from "@/shared/services/catalog/services/catalog-reconcile.service"
import { applyCatalogOnOpen, syncCatalog } from "@/shared/services/catalog/services/catalog-sync.service"
import { makeImageRecord } from "../../../../test/factories"
import { resetStore } from "../../../../test/store-test-utils"

const SRC = join(process.cwd(), "design-system/lib/suite-fixture")
const expected = JSON.parse(readFileSync(join(SRC, "expect.json"), "utf8"))
const CATALOG = ".creative-suite.json"
let tmp: string
let root: string

/** A directory handle over a real folder: just what the catalog code uses. */
function nodeDir(path: string): FileSystemDirectoryHandle {
  return {
    name: path,
    async getDirectoryHandle(n: string) {
      if (!statSync(join(path, n), { throwIfNoEntry: false })?.isDirectory())
        throw new DOMException("nope", "NotFoundError")
      return nodeDir(join(path, n))
    },
    async getFileHandle(n: string, o?: { create?: boolean }) {
      const p = join(path, n)
      if (!statSync(p, { throwIfNoEntry: false })?.isFile()) {
        if (!o?.create) throw new DOMException("nope", "NotFoundError")
        writeFileSync(p, "")
      }
      return {
        async getFile() {
          const s = statSync(p)
          return new File([readFileSync(p)], n, { lastModified: s.mtimeMs })
        },
        async createWritable() {
          let data = ""
          return {
            async write(d: string) {
              data = d
            },
            async close() {
              writeFileSync(p, data)
            }
          }
        }
      }
    }
  } as unknown as FileSystemDirectoryHandle
}

/** The media files of the folder tree, as the folder scan lists them. */
const scan = async () =>
  (function walk(rel: string): { relativePath: string; file: File }[] {
    return readdirSync(join(root, rel), { withFileTypes: true }).flatMap(e =>
      e.isDirectory()
        ? walk(join(rel, e.name))
        : e.name.endsWith(".jpg")
          ? [
              {
                relativePath: join(rel, e.name),
                file: new File([readFileSync(join(root, rel, e.name))], e.name)
              }
            ]
          : []
    )
  })("") as never

const cat = () => JSON.parse(readFileSync(join(root, CATALOG), "utf8")) as Catalog & Record<string, unknown>

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "suite-fixture-"))
  root = join(tmp, "project")
  cpSync(join(SRC, "project"), root, { recursive: true })
})
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

describe("suite fixture (E5-1)", () => {
  it("opens with the expected photos, marks, collections, source and missing, and keeps unknown keys", async () => {
    const dir = nodeDir(root)
    // The folder scan and the import: RONA's own database first, then a photo for every scanned file it lacks.
    const rona = JSON.parse(readFileSync(join(root, ".rona-db.json"), "utf8"))
    const images: ImageRecord[] = rona.images
    const scanned = (await scan()) as unknown as { relativePath: string }[]
    for (const s of scanned)
      if (!images.some(i => i.relativePath === s.relativePath))
        images.push(
          makeImageRecord(`new-${s.relativePath}`, { relativePath: s.relativePath, fileName: s.relativePath })
        )
    const collections: Collection[] = rona.collections

    expect(scanned.map(s => s.relativePath).sort()).toEqual(
      [...expected.media.root, ...expected.media.Picks].sort()
    )
    expect(images).toHaveLength(expected.counts.rona_photos)

    expect(await reconcileCatalog(dir, scan)).toEqual([])
    expect(await applyCatalogOnOpen(dir, { images, collections })).toBe("valid")

    for (const [path, m] of Object.entries<{
      rating: number
      colorLabel: string | null
      flag: string | null
      keywords: string[]
    }>(expected.marks)) {
      const img = images.find(i => i.relativePath === path)
      if (!img) {
        expect(expected.missing).toContain(path) // the only mark without a photo is the missing entry
        continue
      }
      expect<unknown>({
        rating: img.rating,
        colorLabel: img.colorLabel,
        flag: img.flag,
        keywords: img.keywords
      }).toEqual({
        ...m,
        colorLabel: m.colorLabel ?? "none",
        flag: m.flag ?? "none"
      })
    }
    const byId = new Map(images.map(i => [i.id, i.relativePath]))
    for (const [name, members] of Object.entries<string[]>(expected.collections))
      expect(
        collections
          .find(k => k.name === name)
          ?.imageIds.map(i => byId.get(i))
          .sort()
      ).toEqual([...members].sort())
    const edit = images.find(i => i.relativePath === "IMG_0001-edit.jpg")!
    expect(edit.source).toMatchObject(expected.source["IMG_0001-edit.jpg"])

    // One catalog write by RONA (a new rating): missing and unknown keys survive.
    resetStore([])
      .getState()
      .catalog.setProject({
        id: "p",
        name: "suite-fixture",
        mode: "directory",
        createdAt: "x",
        settings: { mode: "directory", previewResolution: 1920, writeSidecars: true },
        images,
        collections,
        smartCollections: [],
        presets: [],
        exportPresets: [],
        thumbSigs: {}
      })
    await syncCatalog(dir, images, collections) // the first sync remembers the state; the catalog already had it
    const before = cat().revision
    const changed = images.map(i => (i.relativePath === "IMG_0005.jpg" ? { ...i, rating: 4 as const } : i))
    expect(await syncCatalog(dir, changed, collections)).toBe("written")
    const out = cat()
    expect(out.revision).toBe(before + 1)
    const byPath = Object.fromEntries(Object.values(out.files).map(f => [f.path, f]))
    expect(byPath["IMG_0005.jpg"].rating).toBe(4)
    expect(byPath["IMG_0007.jpg"]).toMatchObject({ missing: true, rating: 4, keywords: ["lost"] })
    expect(byPath["IMG_0001-edit.jpg"].source).toMatchObject(expected.source["IMG_0001-edit.jpg"])
    expect(out.ext).toHaveProperty(expected.keptUnknownKeys.ext)
    expect(out).toHaveProperty(expected.keptUnknownKeys.topLevel)
    expect(out.collections.map(k => k.name).sort()).toEqual(Object.keys(expected.collections).sort())
  })

  it("reads the other apps' databases with the project-db-view reader", () => {
    for (const [app, file] of Object.entries<string>(expected.projectDbs)) {
      const key = ({ "nata-sort": "nata", "rona-photo": "rona", "kala-video": "kala" } as const)[
        app as "nata-sort" | "rona-photo" | "kala-video"
      ]
      const r = readProjectDb(key, readFileSync(join(root, file), "utf8"))
      expect(r.status).toBe("valid")
      expect(r.view?.files.length).toBeGreaterThan(0)
    }
  })

  it("never wrote into the fixture", () => {
    expect(JSON.parse(readFileSync(join(SRC, "project", CATALOG), "utf8")).revision).toBe(13)
  })
})
