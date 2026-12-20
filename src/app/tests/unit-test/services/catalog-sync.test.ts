import { reconcileCatalog, resolveAmbiguity } from "@/shared/services/catalog/services/catalog-reconcile.service"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import "@/test/node-env"
import { beforeEach, describe, expect, it } from "bun:test"
import { fingerprint, fingerprintOffsets, fullHash, type Catalog } from "@/core/entities/catalog"
import {
  adoptCatalogAfterImport,
  applyCatalogOnOpen,
  syncCatalog
} from "@/shared/services/catalog/services/catalog-sync.service"
import type { ImageRecord } from "@/core/entities/image-record"
import type { Collection } from "@/core/entities/project-db"
import { resetStore } from "../../../../test/store-test-utils"
import { makeImageRecord } from "../../../../test/factories"

const DIR = join(process.cwd(), "design-system/lib/catalog-fixtures")
const fixture = (f: string) => readFileSync(join(DIR, f), "utf8")
const CATALOG = ".creative-suite.json"

/** In-memory folder: flat names only, enough for the catalog and root-level photos. */
function mockDir(initial: Record<string, string | Blob> = {}) {
  const files = new Map<string, string | Blob>(Object.entries(initial))
  const dir = {
    async getFileHandle(name: string, opts?: { create?: boolean }) {
      if (!files.has(name)) {
        if (!opts?.create) throw new DOMException("not found", "NotFoundError")
        files.set(name, "")
      }
      return {
        async getFile() {
          const v = files.get(name)!
          return v instanceof Blob ? new File([v], name) : new File([v], name)
        },
        async createWritable() {
          return {
            async write(data: string) {
              files.set(name, data)
            },
            async close() {}
          }
        }
      }
    },
    files
  }
  return dir as unknown as FileSystemDirectoryHandle & { files: Map<string, string | Blob> }
}

const photo = (id: string, path: string, over: Partial<ImageRecord> = {}): ImageRecord =>
  ({ ...makeImageRecord(id), relativePath: path, fileName: path, ...over }) as ImageRecord
const cat = (d: { files: Map<string, string | Blob> }) => JSON.parse(d.files.get(CATALOG) as string) as Catalog

describe("fingerprint (design-system fixtures)", () => {
  const { cases } = JSON.parse(fixture("fingerprint-cases.json")) as {
    cases: { size: number; seed: number; flipByte?: number; fp: string; fullHash: string }[]
  }
  for (const c of cases) {
    it(`${c.size} B ${c.flipByte ?? ""}`, async () => {
      const b = new Uint8Array(c.size)
      for (let i = 0; i < c.size; i++) b[i] = (i * 31 + c.seed * 7 + (i >> 8)) & 255
      if (c.flipByte !== undefined) b[c.flipByte] ^= 1
      expect(await fingerprint(new Blob([b]))).toBe(c.fp)
      expect(await fullHash(new Blob([b]))).toBe(c.fullHash)
    })
  }
  it("offsets", () => expect(fingerprintOffsets(500000)).toEqual([0, 217232, 434464]))
})

describe("catalog + mirror", () => {
  beforeEach(async () => {
    await applyCatalogOnOpen(mockDir(), { images: [], collections: [] }) // resets the sync state
  })

  it("migrates an old project (database only) into the catalog and keeps images[]", async () => {
    const dir = mockDir({ "a.jpg": "aaaa", "b.jpg": "bbbbbb", "c.jpg": "c" })
    const images = [
      photo("1", "a.jpg", { rating: 4, colorLabel: "red", flag: "pick", keywords: ["x", "y"] }),
      photo("2", "b.jpg"),
      photo("3", "c.jpg")
    ]
    const collections: Collection[] = [{ id: "k1", name: "Best", imageIds: ["2"], createdAt: "t" }]
    const db = { images, collections }
    expect(await applyCatalogOnOpen(dir, db)).toBe("none")
    expect(await syncCatalog(dir, db.images, db.collections)).toBe("written")
    const c = cat(dir)
    const byPath = Object.fromEntries(Object.values(c.files).map(f => [f.path, f]))
    expect(byPath["a.jpg"]).toMatchObject({
      rating: 4,
      colorLabel: "red",
      flag: "pick",
      keywords: ["x", "y"],
      size: 4
    })
    expect(byPath["a.jpg"].fp).toMatch(/^4:/)
    expect(byPath["b.jpg"]).toMatchObject({ rating: 0, colorLabel: null, flag: null }) // in a collection
    expect(byPath["c.jpg"]).toBeUndefined() // lazy: default photo, no collection
    expect(c.collections).toHaveLength(1)
    expect<unknown>(c.collections[0].fileIds).toEqual([
      Object.keys(c.files).find(k => c.files[k].path === "b.jpg")
    ])
    expect(c.writer.app).toBe("rona-photo")
    // images[] untouched
    expect(images[0]).toMatchObject({ rating: 4, colorLabel: "red", flag: "pick", keywords: ["x", "y"] })
    // a second sync of the same data writes nothing
    expect(await syncCatalog(dir, db.images, db.collections)).toBe("unchanged")
  })

  it("shows a catalog written by NATA (valid-full) and prefers it over images[]", async () => {
    const dir = mockDir({ [CATALOG]: fixture("valid-full.json") })
    const c = JSON.parse(fixture("valid-full.json")) as Catalog
    const first = Object.values(c.files)[0]
    const images = [photo("1", first.path, { rating: 1, colorLabel: "none", flag: "none", keywords: [] })]
    const collections: Collection[] = []
    expect(await applyCatalogOnOpen(dir, { images, collections })).toBe("valid")
    expect(images[0]).toMatchObject({
      rating: first.rating,
      colorLabel: first.colorLabel ?? "none",
      flag: first.flag ?? "none",
      keywords: first.keywords
    })
    expect(collections.map(k => k.name)).toEqual(c.collections.map(k => k.name))
  })

  it("mirrors a change into the catalog and merges a concurrent disk change", async () => {
    const dir = mockDir({ "a.jpg": "aaaa", "b.jpg": "bbbb" })
    const images = [photo("1", "a.jpg", { rating: 2 }), photo("2", "b.jpg", { rating: 3 })]
    const db = { images, collections: [] as Collection[] }
    await applyCatalogOnOpen(dir, db)
    await syncCatalog(dir, db.images, db.collections)
    // NATA changes b.jpg's rating on disk while RONA is open
    const c = cat(dir)
    const bId = Object.keys(c.files).find(k => c.files[k].path === "b.jpg")!
    c.files[bId].rating = 5
    c.revision += 1
    c.writer = { app: "nata-sort", version: "1" }
    dir.files.set(CATALOG, JSON.stringify(c))
    // RONA changes a.jpg only
    images[0] = { ...images[0], rating: 5, colorLabel: "blue" }
    expect(await syncCatalog(dir, images, db.collections)).toBe("written")
    const out = cat(dir)
    const byPath = Object.fromEntries(Object.values(out.files).map(f => [f.path, f]))
    expect(byPath["a.jpg"]).toMatchObject({ rating: 5, colorLabel: "blue" })
    expect(byPath["b.jpg"].rating).toBe(5) // NATA's value survived
    expect(out.revision).toBe(c.revision + 1)
    expect(dir.files.get(".creative-suite.json.bak")).toBeTruthy()
  })

  it("carries a hex label both ways and writes the catalog as v2", async () => {
    const dir = mockDir({ "a.jpg": "aaaa", "b.jpg": "bbbb" })
    const images = [photo("1", "a.jpg", { colorLabel: "#14b8a6" }), photo("2", "b.jpg", { rating: 1 })]
    const db = { images, collections: [] as Collection[] }
    await applyCatalogOnOpen(dir, db)
    expect(await syncCatalog(dir, db.images, db.collections)).toBe("written")
    const c = cat(dir)
    expect(c.schemaVersion).toBe(2)
    expect(Object.values(c.files).find(f => f.path === "a.jpg")!.colorLabel).toBe("#14b8a6")
    // another app sets a hex on b.jpg: it reaches the photo at the next sync
    const bId = Object.keys(c.files).find(k => c.files[k].path === "b.jpg")!
    c.files[bId].colorLabel = "#ff00aa"
    c.revision += 1
    dir.files.set(CATALOG, JSON.stringify(c))
    await syncCatalog(dir, db.images, db.collections)
    expect(cat(dir).files[bId].colorLabel).toBe("#ff00aa")
  })

  it("reads a v1 catalogue and rewrites it as v2; a hex label from valid-hex-label shows on the photo", async () => {
    const v1 = JSON.parse(fixture("valid-v1-legacy.json")) as Catalog
    expect(v1.schemaVersion).toBe(1)
    const first = Object.values(v1.files)[0]
    const dir = mockDir({ [CATALOG]: JSON.stringify(v1), [first.path]: "aaaa" })
    const images = [photo("1", first.path)]
    expect(await applyCatalogOnOpen(dir, { images, collections: [] })).toBe("valid")
    images[0] = { ...images[0], colorLabel: "#14b8a6" }
    expect(await syncCatalog(dir, images, [])).toBe("written")
    expect(cat(dir).schemaVersion).toBe(2)
    const hex = JSON.parse(fixture("valid-hex-label.json")) as Catalog
    const hexFile = Object.values(hex.files).find(f => f.colorLabel?.startsWith("#"))!
    const other = mockDir({ [CATALOG]: JSON.stringify(hex) })
    const shown = [photo("2", hexFile.path)]
    expect(await applyCatalogOnOpen(other, { images: shown, collections: [] })).toBe("valid")
    expect(shown[0].colorLabel).toBe(hexFile.colorLabel!)
  })

  it("never writes a corrupt or readonly catalog", async () => {
    for (const f of ["corrupt-truncated.json", "readonly-future-version.json"]) {
      const text = fixture(f)
      const dir = mockDir({ [CATALOG]: text, "a.jpg": "aaaa" })
      const images = [photo("1", "a.jpg", { rating: 3 })]
      const status = await applyCatalogOnOpen(dir, { images, collections: [] })
      expect(status).toBe(f.startsWith("corrupt") ? "corrupt" : "readonly")
      expect<unknown>(await syncCatalog(dir, images, [])).toBe(status)
      expect(dir.files.get(CATALOG)).toBe(text)
      expect(dir.files.has(".creative-suite.json.bak")).toBe(false)
    }
  })

  it("keeps unknown keys and ext", async () => {
    const full = JSON.parse(fixture("valid-full.json")) as Catalog
    full.ext = { "nata-sort": { keep: true } }
    const dir = mockDir({ [CATALOG]: JSON.stringify(full), "n.jpg": "nnnn" })
    const images = [photo("1", "n.jpg", { rating: 1 })]
    await applyCatalogOnOpen(dir, { images, collections: [] })
    await syncCatalog(dir, images, [])
    expect(cat(dir).ext).toEqual({ "nata-sort": { keep: true } })
    expect(Object.keys(cat(dir).files)).toHaveLength(Object.keys(full.files).length + 1)
  })
})

describe("matching on open", () => {
  /** A catalog with one entry per `[path, content]`, fingerprinted from that content. */
  async function setup(entries: Record<string, string>, onDisk: Record<string, string>) {
    const full = JSON.parse(fixture("valid-minimal.json")) as Catalog
    full.files = {}
    for (const [path, content] of Object.entries(entries))
      full.files[`id-${path}`] = {
        path,
        size: content.length,
        mtime: 1,
        fp: await fingerprint(new Blob([content])),
        rating: 3,
        colorLabel: null,
        flag: null,
        keywords: []
      }
    const dir = mockDir({ [CATALOG]: JSON.stringify(full) })
    for (const [path, content] of Object.entries(onDisk)) if (!path.includes("/")) dir.files.set(path, content)
    const scanned = Object.entries(onDisk).map(([relativePath, content]) => ({
      relativePath,
      file: new File([content], relativePath.split("/").pop()!)
    }))
    return { dir, scan: async () => scanned as never }
  }

  it("keeps an entry whose path still exists and clears its missing mark", async () => {
    const { dir, scan } = await setup({ "a.jpg": "aaaa" }, { "a.jpg": "aaaa" })
    const c = cat(dir)
    c.files["id-a.jpg"].missing = true
    dir.files.set(CATALOG, JSON.stringify(c))
    expect(await reconcileCatalog(dir, scan)).toEqual([])
    expect(cat(dir).files["id-a.jpg"].missing).toBeUndefined()
  })

  it("follows one candidate with the same fingerprint", async () => {
    const { dir, scan } = await setup({ "a.jpg": "aaaa" }, { "Sorted/a.jpg": "aaaa" })
    expect(await reconcileCatalog(dir, scan)).toEqual([])
    expect(cat(dir).files["id-a.jpg"]).toMatchObject({ path: "Sorted/a.jpg", rating: 3 })
  })

  it("marks the entry missing, metadata kept, when nothing matches", async () => {
    const { dir, scan } = await setup({ "a.jpg": "aaaa" }, { "x.jpg": "xxxx" })
    expect(await reconcileCatalog(dir, scan)).toEqual([])
    expect(cat(dir).files["id-a.jpg"]).toMatchObject({ path: "a.jpg", missing: true, rating: 3 })
  })

  it("returns an ambiguity, changes nothing, and resolves to the chosen file or to missing", async () => {
    const { dir, scan } = await setup({ "a.jpg": "aaaa" }, { "S1/a.jpg": "aaaa", "S2/a.jpg": "aaaa" })
    const asked = await reconcileCatalog(dir, scan)
    expect(asked).toHaveLength(1)
    expect(asked[0].candidates.map(c => c.path).sort()).toEqual(["S1/a.jpg", "S2/a.jpg"])
    expect(cat(dir).files["id-a.jpg"]).toMatchObject({ path: "a.jpg" })
    expect(cat(dir).files["id-a.jpg"].missing).toBeUndefined()
    await resolveAmbiguity(dir, "id-a.jpg", "S2/a.jpg")
    expect(cat(dir).files["id-a.jpg"].path).toBe("S2/a.jpg")
    await resolveAmbiguity(dir, "id-a.jpg", null)
    expect(cat(dir).files["id-a.jpg"].missing).toBe(true)
  })
})

describe("a fresh project in a folder that already has a NATA catalog", () => {
  it("keeps NATA's data, follows the moved file and shows both in the project", async () => {
    const files = { "photo_1.jpg": "one-one", "photo_2.jpg": "two-two-two" }
    const full = JSON.parse(fixture("valid-minimal.json")) as Catalog
    full.revision = 1
    full.writer = { app: "nata-sort", version: "1" }
    full.files = {
      a1: {
        path: "photo_1.jpg",
        size: files["photo_1.jpg"].length,
        mtime: 1,
        fp: await fingerprint(new Blob([files["photo_1.jpg"]])),
        rating: 4,
        colorLabel: "blue",
        flag: "pick",
        keywords: []
      },
      a2: {
        path: "photo_2.jpg",
        size: files["photo_2.jpg"].length,
        mtime: 1,
        fp: await fingerprint(new Blob([files["photo_2.jpg"]])),
        rating: 2,
        colorLabel: "purple",
        flag: "reject",
        keywords: ["x"]
      }
    }
    const dir = mockDir({ [CATALOG]: JSON.stringify(full), "photo_2.jpg": files["photo_2.jpg"] })
    // photo_1.jpg now lives in Sorted/ (outside RONA): the scan finds it there.
    const scan = async () =>
      [
        { relativePath: "photo_2.jpg", file: new File([files["photo_2.jpg"]], "photo_2.jpg") },
        { relativePath: "Sorted/photo_1.jpg", file: new File([files["photo_1.jpg"]], "photo_1.jpg") }
      ] as never
    expect(await reconcileCatalog(dir, scan)).toEqual([])
    await applyCatalogOnOpen(dir, { images: [], collections: [] })

    // The import then creates photos with RONA's defaults.
    const store = resetStore([])
    store.getState().catalog.setProject({
      id: "p1",
      name: "Fresh",
      mode: "directory",
      createdAt: "x",
      settings: { mode: "directory", previewResolution: 1920, writeSidecars: true },
      images: [photo("i1", "Sorted/photo_1.jpg"), photo("i2", "photo_2.jpg")],
      collections: [],
      smartCollections: [],
      presets: [],
      exportPresets: [],
      thumbSigs: {}
    })
    const state = () => store.getState().catalog
    await syncCatalog(dir, state().images, state().collections)

    const c = cat(dir)
    expect(c.files.a1).toMatchObject({ path: "Sorted/photo_1.jpg", rating: 4, colorLabel: "blue", flag: "pick" })
    expect(c.files.a2).toMatchObject({ rating: 2, colorLabel: "purple", flag: "reject", keywords: ["x"] })
    expect(state().images.find(i => i.id === "i2")).toMatchObject({
      rating: 2,
      colorLabel: "purple",
      flag: "reject",
      keywords: ["x"]
    })
    expect(state().images.find(i => i.id === "i1")).toMatchObject({ rating: 4, colorLabel: "blue", flag: "pick" })

    // A later change in RONA is still mirrored.
    state().setRating(["i2"], 5)
    await syncCatalog(dir, state().images, state().collections)
    expect(cat(dir).files.a2.rating).toBe(5)
    expect(cat(dir).files.a1.rating).toBe(4)
  })

  const baseCatalog = (collections: Catalog["collections"]) =>
    JSON.stringify({
      app: "creative-suite",
      schemaVersion: 1,
      revision: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
      writer: { app: "nata-sort", version: "1" },
      files: {
        f1: {
          path: "Good/a.jpg",
          size: 1,
          mtime: 1,
          fp: "1:a:b:c",
          rating: 0,
          colorLabel: null,
          flag: null,
          keywords: []
        }
      },
      collections,
      ext: {}
    })
  const load = (images: ImageRecord[], collections: Collection[]) => {
    const store = resetStore([])
    store.getState().catalog.setProject({
      id: "p1",
      name: "P",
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
    return store
  }

  it("does not bring back a collection another app deleted, but still pushes a new RONA one", async () => {
    const dir = mockDir({ [CATALOG]: baseCatalog([{ id: "n1", name: "Good", fileIds: ["f1"], createdAt: "t" }]) })
    const db = { images: [photo("i1", "Good/a.jpg")], collections: [] as Collection[] }
    await applyCatalogOnOpen(dir, db)
    const store = load(db.images, db.collections)
    await syncCatalog(dir, store.getState().catalog.images, store.getState().catalog.collections)
    expect(store.getState().catalog.collections[0].catalogSynced).toBe(true)
    // RONA saved the flag in .rona-db.json; NATA deletes n1; RONA has a new collection never synced.
    const saved = [
      ...store.getState().catalog.collections,
      { id: "r1", name: "Mine", imageIds: ["i1"], createdAt: "t" }
    ]
    const c = cat(dir)
    c.collections = []
    dir.files.set(CATALOG, JSON.stringify(c))
    const reopened = { images: [photo("i1", "Good/a.jpg")], collections: saved as Collection[] }
    await applyCatalogOnOpen(dir, reopened)
    expect(reopened.collections.map(k => k.id)).toEqual(["r1"])
    const s2 = load(reopened.images, reopened.collections)
    await syncCatalog(dir, s2.getState().catalog.images, s2.getState().catalog.collections)
    expect(cat(dir).collections.map(k => k.id)).toEqual(["r1"])
  })

  it("keeps members whose files are imported after open when the collection is edited", async () => {
    const dir = mockDir({ [CATALOG]: baseCatalog([{ id: "n1", name: "Good", fileIds: ["f1"], createdAt: "t" }]) })
    const db = { images: [] as ImageRecord[], collections: [] as Collection[] }
    await applyCatalogOnOpen(dir, db) // Good/a.jpg is not a photo yet: the member is dropped
    const store = load(db.images, db.collections)
    await syncCatalog(dir, [], store.getState().catalog.collections)
    // the unknown file is imported, then the user renames the collection
    store.setState(s => {
      s.catalog.images.push(photo("i1", "Good/a.jpg"))
    })
    await adoptCatalogAfterImport(dir)
    expect(store.getState().catalog.collections[0].imageIds).toEqual(["i1"])
    store.getState().catalog.renameCollection("n1", "Better")
    await syncCatalog(dir, store.getState().catalog.images, store.getState().catalog.collections)
    expect(cat(dir).collections[0]).toMatchObject({ name: "Better", fileIds: ["f1"] })
  })

  // NATA writes a sort folder as a collection whose members are files in a subfolder; RONA meets it on open.
  const sortedCatalog = (fileIds = ["f1", "f2"], name = "Good") =>
    JSON.stringify({
      ...JSON.parse(baseCatalog([{ id: "n1", name, fileIds, createdAt: "t" }])),
      files: Object.fromEntries(
        ["a", "b", "c"].map((x, i) => [
          `f${i + 1}`,
          {
            path: `Good/${x}.jpg`,
            size: 1,
            mtime: 1,
            fp: "1:a:b:c",
            rating: 0,
            colorLabel: null,
            flag: null,
            keywords: []
          }
        ])
      )
    })
  /** A fresh project: the catalog is read before any photo exists, then the folder's files are imported. */
  const openFresh = async (dir: ReturnType<typeof mockDir>, paths: string[]) => {
    const db = { images: [] as ImageRecord[], collections: [] as Collection[] }
    await applyCatalogOnOpen(dir, db)
    const store = load(db.images, db.collections)
    store.setState(s => {
      for (const [i, p] of paths.entries()) s.catalog.images.push(photo(`i${i + 1}`, p))
    })
    return store
  }

  it("an outdated copy of a collection handed to a sync is not taken for members taken out", async () => {
    const dir = mockDir({ [CATALOG]: sortedCatalog() })
    const store = await openFresh(dir, ["Good/a.jpg", "Good/b.jpg"])
    // The save after the import copied the project before the catalog's members were joined to it.
    const outdated = structuredClone(store.getState().catalog.collections)
    await adoptCatalogAfterImport(dir)
    expect(store.getState().catalog.collections[0].imageIds).toEqual(["i1", "i2"])
    await syncCatalog(dir, store.getState().catalog.images, outdated)
    expect(cat(dir).collections[0].fileIds).toEqual(["f1", "f2"])
    expect(store.getState().catalog.collections[0].imageIds).toEqual(["i1", "i2"])
  })

  it("merges three ways: RONA's rename and additions stay, another app's removals follow, unimported members stay", async () => {
    const dir = mockDir({ [CATALOG]: sortedCatalog(["f1", "f2", "f3"]) })
    // Good/c.jpg (f3) is not a photo in RONA (not imported): it must never be dropped from the catalog.
    const store = await openFresh(dir, ["Good/a.jpg", "Good/b.jpg", "x.jpg"])
    store.getState().catalog.renameCollection("n1", "Best") // before the first sync after the import
    await adoptCatalogAfterImport(dir)
    expect(store.getState().catalog.collections[0]).toMatchObject({ name: "Best", imageIds: ["i1", "i2"] })
    expect(cat(dir).collections[0]).toMatchObject({ name: "Best", fileIds: ["f1", "f2", "f3"] })

    // Another app takes b out; RONA adds x.jpg.
    const c = cat(dir)
    c.collections[0].fileIds = ["f1", "f3"]
    dir.files.set(CATALOG, JSON.stringify(c))
    store.getState().catalog.addToCollection(["i3"], "n1")
    dir.files.set("x.jpg", new Blob(["x"]))
    await syncCatalog(dir, store.getState().catalog.images, store.getState().catalog.collections)
    expect(store.getState().catalog.collections[0].imageIds).toEqual(["i1", "i3"])
    const after = cat(dir)
    const x = Object.entries(after.files).find(([, f]) => f.path === "x.jpg")?.[0]
    expect<unknown>(after.collections[0].fileIds).toEqual(["f1", "f3", x])
  })

  it("a synced collection another app deletes while RONA is open leaves at the next sync", async () => {
    const dir = mockDir({ [CATALOG]: sortedCatalog() })
    const store = await openFresh(dir, ["Good/a.jpg"])
    await adoptCatalogAfterImport(dir)
    const c = cat(dir)
    c.collections = []
    dir.files.set(CATALOG, JSON.stringify(c))
    await syncCatalog(dir, store.getState().catalog.images, store.getState().catalog.collections)
    expect(store.getState().catalog.collections).toEqual([])
    expect(cat(dir).collections).toEqual([])
  })

  it("a collection created while a sync runs is not marked synced, so it is still pushed", async () => {
    const dir = mockDir({ [CATALOG]: sortedCatalog() })
    const store = await openFresh(dir, ["Good/a.jpg"])
    const before = store.getState().catalog.collections // the copy the sync was handed
    store.getState().catalog.createCollection("Later")
    await syncCatalog(dir, store.getState().catalog.images, before)
    const later = store.getState().catalog.collections.find(k => k.name === "Later")!
    expect(later.catalogSynced).toBeFalsy()
    await syncCatalog(dir, store.getState().catalog.images, store.getState().catalog.collections)
    expect(cat(dir).collections.map(k => k.name)).toEqual(["Good", "Later"])
  })
})
