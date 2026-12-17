import { describe, it, expect } from "bun:test"
import type { Catalog } from "../../../../entities/catalog/types/catalog.types"
import { recordExport } from "../../../helpers/export-entry.helpers"
import { catalogStatus, mergeCatalog } from "../../../../entities/catalog/helpers/catalog.helpers"

const empty = (): Catalog => ({
  app: "creative-suite",
  schemaVersion: 1,
  revision: 1,
  updatedAt: "2026-01-01T00:00:00.000Z",
  writer: { app: "rona-photo", version: "1" },
  files: {},
  collections: [],
  ext: {}
})
const newId = (): string => crypto.randomUUID()
const info = { size: 10, mtime: 5, fp: "10:a:b:c" }
const source = { path: "a/IMG_1.jpg", fp: "99:x:y:z", app: "rona-photo" }
const marks = { rating: 4 as const, colorLabel: "green" as const, flag: "pick" as const, keywords: ["wedding"] }

describe("recordExport (E3-5)", () => {
  it("creates an entry with the source link and a copy of the original's marks", () => {
    const c = empty()
    expect(recordExport(c, "a/IMG_1-edit.jpg", info, source, marks, newId)).toBe(true)
    const [e] = Object.values(c.files)
    expect(e).toMatchObject({ path: "a/IMG_1-edit.jpg", ...info, ...marks, source })
    expect(e.keywords).not.toBe(marks.keywords)
    expect(catalogStatus(JSON.stringify(c))).toBe("valid")
  })

  it("re-export updates fp/size/mtime/source but keeps marks the user changed", () => {
    const c = empty()
    recordExport(c, "a/x.jpg", info, source, marks, newId)
    const [id] = Object.keys(c.files)
    c.files[id].rating = 1
    c.files[id].flag = "reject"
    const next = { size: 20, mtime: 9, fp: "20:q:r:s" }
    const src2 = { ...source, fp: "100:x:y:z" }
    expect(recordExport(c, "a/x.jpg", next, src2, marks, newId)).toBe(true)
    expect(Object.keys(c.files)).toEqual([id])
    expect(c.files[id]).toMatchObject({ ...next, source: src2, rating: 1, flag: "reject" })
  })

  it("reports no change for an identical re-export", () => {
    const c = empty()
    recordExport(c, "a/x.jpg", info, source, marks, newId)
    expect(recordExport(c, "a/x.jpg", info, source, marks, newId)).toBe(false)
  })

  it("keeps the source through a three-way merge and clears a missing mark", () => {
    const base = empty()
    recordExport(base, "a/x.jpg", info, source, marks, newId)
    base.files[Object.keys(base.files)[0]].missing = true
    const mine = structuredClone(base)
    recordExport(mine, "a/x.jpg", { ...info, fp: "10:n:n:n" }, { ...source, fp: "7:7:7:7" }, marks, newId)
    const merged = mergeCatalog(base, mine, structuredClone(base))
    const e = Object.values(merged.files)[0]
    expect(e.source?.fp).toBe("7:7:7:7")
    expect(e.missing).toBeUndefined()
  })
})
