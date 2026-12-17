/** core/project's shared catalog with a fake host: what RONA writes, what it adopts, and what it leaves alone. */
import { describe, it, expect, vi } from "bun:test"
import { createCatalogSync } from "../../../services/catalog-sync.service"
import { recordExportedFile } from "../../../services/export-source.service"
import { updateCatalog } from "../../../services/catalog-file.service"
import { reconcileCatalog } from "../../../services/catalog-reconcile.service"
import type { CatalogHost } from "../../../types/catalog-file.types"
import type { Catalog } from "../../../../entities/catalog/types/catalog.types"
import { FakeDir } from "../../../../../test/fake-dir"
import { makeImageRecord } from "../../../../../test/factories"

const writer = { app: "rona-photo", version: "9" } as const
let n = 0
const newId = () => `id-${++n}`
const folder = () => {
  const dir = new FakeDir("shoot")
  dir.put("a.jpg", "aaaa")
  return dir
}
const handle = (dir: FakeDir) => dir as unknown as FileSystemDirectoryHandle
const read = async (dir: FakeDir) => JSON.parse((await dir.text(".creative-suite.json"))!) as Catalog

/** A host holding one rated photo, recording what the engine asks it to change. */
function host() {
  const open = {
    projectId: "p1",
    projectMode: "directory",
    images: [{ ...makeImageRecord("a"), relativePath: "a.jpg", rating: 3 as const }],
    collections: [] as CatalogHost["current"] extends () => infer C
      ? C extends { collections: infer L }
        ? L
        : never
      : never,
    catalogStatus: "none" as const,
    readOnly: false
  }
  const statuses: string[] = []
  const h: CatalogHost = {
    current: () => open,
    setStatus: s => statuses.push(s),
    adopt: () => undefined,
    markSynced: () => undefined,
    writer,
    newId
  }
  return { h, open, statuses }
}

describe("createCatalogSync", () => {
  it("writes the marks of the project it was opened for, with a backup from the second revision on", async () => {
    const dir = folder()
    const { h, open } = host()
    const sync = createCatalogSync(h)
    const opened = await sync.readCatalogForOpen(handle(dir), { id: "p1", images: open.images, collections: [] })
    expect(opened.status).toBe("none")
    opened.commit()
    expect(await sync.syncCatalog(handle(dir), open.images, [])).toBe("written")
    const first = await read(dir)
    expect([first.revision, first.writer, Object.values(first.files)[0].rating]).toEqual([1, writer, 3])
    expect(await sync.syncCatalog(handle(dir), [{ ...open.images[0], rating: 5 }], [])).toBe("written")
    expect((await read(dir)).revision).toBe(2)
    expect(JSON.parse((await dir.text(".creative-suite.json.bak"))!).revision).toBe(1)
  })

  it("never writes a damaged catalog, and fails for a project that was never loaded", async () => {
    const dir = folder()
    dir.put(".creative-suite.json", "{ nope")
    const { h, open, statuses } = host()
    const sync = createCatalogSync(h)
    expect(await sync.syncCatalog(handle(dir), open.images, [])).toBe("failed")
    ;(await sync.readCatalogForOpen(handle(dir), { id: "p1", images: open.images, collections: [] })).commit()
    expect(await sync.syncCatalog(handle(dir), open.images, [])).toBe("corrupt")
    expect(statuses).toEqual(["corrupt"])
    expect(await dir.text(".creative-suite.json")).toBe("{ nope")
  })

  it("links an export to its source and leaves an unchanged catalog alone", async () => {
    const dir = folder()
    dir.put("a-1.jpg", "out")
    const image = { ...makeImageRecord("a"), relativePath: "a.jpg", rating: 2 as const }
    expect(await recordExportedFile(handle(dir), "a-1.jpg", image, writer, newId)).toBe("written")
    expect(Object.values((await read(dir)).files)[0].source?.path).toBe("a.jpg")
    expect(await updateCatalog(handle(dir), () => false, writer)).toBe("unchanged")
  })
})

describe("a catalog the folder will not give", () => {
  const denied = () => new DOMException("permission revoked", "NotAllowedError")

  it("opens without it, and a failing sync or refresh says failed instead of throwing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const dir = folder()
    const { h, open, statuses } = host()
    const sync = createCatalogSync(h)
    const lost = vi.spyOn(dir, "getFileHandle").mockRejectedValue(denied())
    const opened = await sync.readCatalogForOpen(handle(dir), { id: "p1", images: open.images, collections: [] })
    expect(opened.status).toBe("none")
    opened.commit()
    expect(await sync.syncCatalog(handle(dir), open.images, [])).toBe("failed")
    expect(await sync.refreshCatalog()).toBeNull()
    expect([statuses, dir.log, warn.mock.calls.length]).toEqual([[], [], 4])
    lost.mockRestore()
    expect(await sync.refreshCatalog()).toBeNull()
    expect(Object.values((await read(dir)).files)[0].rating).toBe(3)
    warn.mockRestore()
  })

  it("leaves matching and exporting undone without failing the open or the export", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const dir = folder()
    dir.put("a-1.jpg", "out")
    const image = { ...makeImageRecord("a"), relativePath: "a.jpg" }
    dir.hooks.beforeClose = () => {
      throw new DOMException("disk full", "QuotaExceededError")
    }
    expect(await recordExportedFile(handle(dir), "a-1.jpg", image, writer, newId)).toBe("failed")
    expect(await dir.text(".creative-suite.json")).not.toContain("a-1.jpg")
    vi.spyOn(dir, "getFileHandle").mockRejectedValue(denied())
    const scan = vi.fn()
    expect(await reconcileCatalog(handle(dir), scan, writer)).toEqual([])
    expect(scan).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it("answers nothing to export onto the original itself", async () => {
    const dir = folder()
    const image = { ...makeImageRecord("a"), relativePath: "a.jpg" }
    expect(await recordExportedFile(handle(dir), "a.jpg", image, writer, newId)).toBe("unchanged")
    expect(dir.log).toEqual([])
  })
})
