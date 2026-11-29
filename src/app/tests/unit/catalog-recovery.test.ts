// @vitest-environment node
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Catalog } from "@/shared/entities/catalog"
import { useAppStore } from "@/app/stores"
import {
  hasValidBackup,
  readCatalog,
  recoverCatalog,
  updateCatalog
} from "@/shared/services/catalog/services/catalog-file.service"
import { recoverFromBanner } from "@/shared/services/catalog/services/catalog-recovery.service"
import {
  applyCatalogOnOpen,
  refreshCatalog,
  syncCatalog
} from "@/shared/services/catalog/services/catalog-sync.service"
import type { Collection } from "@/shared/entities/project-db"
import type { ImageRecord } from "@/shared/entities/image-record"
import { resetStore } from "../../../../tests/store-test-utils"
import { makeImageRecord } from "../../../../tests/factories"

const toasts = vi.hoisted(() => vi.fn())
vi.mock("@/shared/components/ui/services/toast.service", async orig => ({
  ...(await orig<object>()),
  toast: toasts
}))

const fixture = (f: string) => readFileSync(join(process.cwd(), "design-system/lib/catalog-fixtures", f), "utf8")
const CATALOG = ".creative-suite.json"
const BAK = ".creative-suite.json.bak"

type Tree = Map<string, string | Tree>

/** In-memory folder with subfolders, `removeEntry` and the writable swap the catalog code relies on. */
function mockDir(
  initial: Record<string, string> = {},
  tree: Tree = new Map()
): FileSystemDirectoryHandle & { tree: Tree } {
  for (const [k, v] of Object.entries(initial)) tree.set(k, v)
  return {
    tree,
    async getDirectoryHandle(name: string) {
      const d = tree.get(name)
      if (!(d instanceof Map)) throw new DOMException("nf", "NotFoundError")
      return mockDir({}, d)
    },
    async getFileHandle(name: string, opts?: { create?: boolean }) {
      if (typeof tree.get(name) !== "string") {
        if (!opts?.create) throw new DOMException("nf", "NotFoundError")
        tree.set(name, "")
      }
      return {
        getFile: async () => new File([tree.get(name) as string], name),
        createWritable: async () => ({
          write: async (d: string) => void tree.set(name, d),
          close: async () => undefined
        })
      }
    },
    async removeEntry(name: string) {
      if (!tree.delete(name)) throw new DOMException("nf", "NotFoundError")
    }
  } as unknown as FileSystemDirectoryHandle & { tree: Tree }
}

const names = (d: { tree: Tree }) => [...d.tree.keys()]
const quarantined = (d: { tree: Tree }) => names(d).filter(n => /^\.creative-suite\.corrupt-.+\.json$/.test(n))
const photo = (id: string, path: string, over: Partial<ImageRecord> = {}): ImageRecord =>
  ({ ...makeImageRecord(id), relativePath: path, fileName: path, ...over }) as ImageRecord

describe("recovering a corrupt catalog (E2-8)", () => {
  it("restores a valid backup after quarantining the damaged file", async () => {
    const damaged = fixture("corrupt-truncated.json")
    const good = fixture("valid-full.json")
    const dir = mockDir({ [CATALOG]: damaged, [BAK]: good })
    expect(await hasValidBackup(dir)).toBe(true)
    await recoverCatalog(dir, "backup")
    expect(dir.tree.get(CATALOG)).toBe(good)
    const [q] = quarantined(dir)
    expect(dir.tree.get(q)).toBe(damaged)
    expect((await readCatalog(dir)).status).toBe("valid")
  })

  it("starts a new catalog when there is no valid backup, keeping the damaged copy", async () => {
    const damaged = fixture("corrupt-truncated.json")
    const dir = mockDir({ [CATALOG]: damaged, [BAK]: "not json" })
    expect(await hasValidBackup(dir)).toBe(false)
    await recoverCatalog(dir, "fresh")
    expect(dir.tree.has(CATALOG)).toBe(false)
    expect(dir.tree.get(quarantined(dir)[0])).toBe(damaged)
    expect(await updateCatalog(dir, c => ((c.ext.x = 1), true))).toBe("written")
    expect((await readCatalog(dir)).status).toBe("valid")
  })

  it("restoring an invalid backup fails and leaves the damaged file where it is", async () => {
    const damaged = fixture("corrupt-truncated.json")
    const dir = mockDir({ [CATALOG]: damaged, [BAK]: damaged })
    await expect(recoverCatalog(dir, "backup")).rejects.toThrow()
    expect(dir.tree.get(CATALOG)).toBe(damaged)
    expect(quarantined(dir)).toHaveLength(0)
  })

  it("leaves a catalog that is not damaged alone", async () => {
    const good = fixture("valid-full.json")
    const dir = mockDir({ [CATALOG]: good })
    await recoverCatalog(dir, "fresh")
    expect(dir.tree.get(CATALOG)).toBe(good)
    expect(quarantined(dir)).toHaveLength(0)
  })
})

describe("the banner's action", () => {
  beforeEach(() => {
    resetStore()
    toasts.mockClear()
  })

  it("restores, reopens the catalog and says so; a failure keeps the damaged file and says so", async () => {
    const good = fixture("valid-full.json")
    const dir = mockDir({ [CATALOG]: fixture("corrupt-truncated.json"), [BAK]: good })
    const db = { images: [] as ImageRecord[], collections: [] as Collection[] }
    expect(await applyCatalogOnOpen(dir, db)).toBe("corrupt")
    useAppStore.getState().catalog.setCatalogStatus("corrupt")
    expect(await recoverFromBanner("backup")).toBe(true)
    expect(useAppStore.getState().catalog.catalogStatus).toBe("valid")
    expect(toasts).toHaveBeenLastCalledWith({ type: "success", title: "Catalog restored" })
    // a second damage with no usable backup: restoring fails, the file stays, the status stays corrupt
    dir.tree.set(CATALOG, "{")
    dir.tree.set(BAK, "{")
    useAppStore.getState().catalog.setCatalogStatus("corrupt")
    expect(await recoverFromBanner("backup")).toBe(false)
    expect(dir.tree.get(CATALOG)).toBe("{")
    expect(useAppStore.getState().catalog.catalogStatus).toBe("corrupt")
    expect(toasts).toHaveBeenLastCalledWith({ type: "error", title: "The catalog could not be restored." })
  })

  it("starts a new catalog and writes it from the project", async () => {
    const dir = mockDir({ [CATALOG]: "{", "a.jpg": "aaaa" })
    const db = { images: [photo("1", "a.jpg", { rating: 3 })], collections: [] as Collection[] }
    await applyCatalogOnOpen(dir, db)
    useAppStore.setState(s => {
      s.catalog.images = db.images
    })
    expect(await recoverFromBanner("fresh")).toBe(true)
    expect(toasts).toHaveBeenLastCalledWith({ type: "success", title: "New catalog started" })
    expect(quarantined(dir)).toHaveLength(1)
    const c = JSON.parse(dir.tree.get(CATALOG) as string) as Catalog
    expect(Object.values(c.files)).toMatchObject([{ path: "a.jpg", rating: 3 }])
  })
})

describe("following other apps while open", () => {
  beforeEach(() => {
    resetStore()
  })

  it("applies another app's change on return and names it once", async () => {
    const full = JSON.parse(fixture("valid-minimal.json")) as Catalog
    const dir = mockDir({ [CATALOG]: JSON.stringify(full), "a.jpg": "aaaa" })
    const images = [photo("1", "a.jpg", { rating: 2 })]
    await applyCatalogOnOpen(dir, { images, collections: [] })
    useAppStore.setState(s => {
      s.catalog.images = images
    })
    await syncCatalog(dir, images, [])
    const written = JSON.parse(dir.tree.get(CATALOG) as string) as Catalog
    expect(await refreshCatalog()).toBeNull() // nothing new, and its own write is not news
    const id = Object.keys(written.files)[0]
    written.files[id].rating = 5
    written.revision += 1
    written.writer = { app: "nata-sort", version: "1" }
    dir.tree.set(CATALOG, JSON.stringify(written))
    expect(await refreshCatalog()).toBe("nata-sort")
    expect(useAppStore.getState().catalog.images[0].rating).toBe(5)
    expect(await refreshCatalog()).toBeNull()
  })
})

describe("version compatibility (E2-9)", () => {
  beforeEach(async () => {
    await applyCatalogOnOpen(mockDir(), { images: [], collections: [] })
  })

  it("keeps unknown keys at the top, in files and in collections across a RONA rewrite", async () => {
    const full = JSON.parse(fixture("valid-full.json")) as Catalog & Record<string, unknown>
    full.future = { a: 1 }
    const f0 = Object.values(full.files)[0] as unknown as Record<string, unknown>
    f0.tags2 = ["z"]
    ;(full.collections[0] as unknown as Record<string, unknown>).color = "red"
    const dir = mockDir({ [CATALOG]: JSON.stringify(full), "n.jpg": "nnnn" })
    const db = { images: [photo("1", "n.jpg", { rating: 1 })], collections: [] as Collection[] }
    await applyCatalogOnOpen(dir, db)
    expect(await syncCatalog(dir, db.images, db.collections)).toBe("written")
    const out = JSON.parse(dir.tree.get(CATALOG) as string) as Catalog & Record<string, unknown>
    expect(out.future).toEqual({ a: 1 })
    expect((Object.values(out.files)[0] as unknown as Record<string, unknown>).tags2).toEqual(["z"])
    expect((out.collections[0] as unknown as Record<string, unknown>).color).toBe("red")
  })

  it("never writes a newer schema, nor its backup, and a valid file with nothing to change stays byte-identical", async () => {
    const newer = fixture("readonly-future-version.json")
    const dir = mockDir({ [CATALOG]: newer })
    expect(await updateCatalog(dir, () => true)).toBe("readonly")
    expect(dir.tree.get(CATALOG)).toBe(newer)
    expect(dir.tree.has(BAK)).toBe(false)
    const good = fixture("valid-full.json")
    const same = mockDir({ [CATALOG]: good })
    expect(await updateCatalog(same, () => false)).toBe("unchanged")
    expect(same.tree.get(CATALOG)).toBe(good)
  })
})

describe("OPFS project catalog (E2-10)", () => {
  it("keeps the catalog in the project folder and fingerprints photos under originals/", async () => {
    resetStore() // mode: opfs
    const dir = mockDir({}, new Map([["originals", new Map([["a.jpg", "aaaa"]])]]))
    const images = [photo("1", "a.jpg", { rating: 4 })]
    await applyCatalogOnOpen(dir, { images, collections: [] })
    expect(await syncCatalog(dir, images, [])).toBe("written")
    const c = JSON.parse(dir.tree.get(CATALOG) as string) as Catalog
    expect(Object.values(c.files)).toMatchObject([{ path: "a.jpg", rating: 4, size: 4 }])
  })
})
