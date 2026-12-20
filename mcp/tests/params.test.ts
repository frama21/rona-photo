import "@/test/node-env"
import { describe, expect, it } from "bun:test"
import {
  compactParams,
  isSafeRelativePath,
  matchesPhotoFilter,
  parseAdjust,
  parseApplyPreset,
  parseExport,
  parseListPhotos,
  parsePhotos,
  parseSetMarks,
  resolvePhotos,
  type McpPhotoLike
} from "../../src/core/entities/mcp-bridge/index"

const photo = (id: string, over: Partial<McpPhotoLike> = {}): McpPhotoLike => ({
  id,
  fileName: `${id}.jpg`,
  relativePath: `shoot/${id}.jpg`,
  rating: 0,
  colorLabel: "none",
  flag: "none",
  keywords: [],
  dimensions: { width: 10, height: 10 },
  captureDate: "",
  exif: {},
  ...over
})

describe("tool params (untrusted)", () => {
  it("list_photos defaults and bounds", () => {
    expect(parseListPhotos({})).toMatchObject({ ok: true, value: { limit: 200, offset: 0 } })
    expect(parseListPhotos({ limit: 0 }).ok).toBe(false)
    expect(parseListPhotos({ limit: 5000 }).ok).toBe(false)
    expect(parseListPhotos({ min_rating: 6 }).ok).toBe(false)
    expect(parseListPhotos({ flag: "maybe" }).ok).toBe(false)
    expect(parseListPhotos({ label: "pink" }).ok).toBe(false)
  })

  it("a label is a preset, none, or a lowercase #rrggbb", () => {
    for (const label of ["red", "none", "#14b8a6"]) {
      expect(parseListPhotos({ label })).toMatchObject({ ok: true, value: { label } })
      expect(parseSetMarks({ photos: ["a"], label })).toMatchObject({ ok: true, value: { label } })
    }
    for (const label of ["#14B8A6", "#abc", "#14b8a6ff", "14b8a6", "#14b8a", 7, null]) {
      expect(parseListPhotos({ label }).ok).toBe(false)
      expect(parseSetMarks({ photos: ["a"], label }).ok).toBe(false)
    }
    const r = parseSetMarks({ photos: ["a"], label: "teal" })
    expect(r.ok === false && r.message).toContain("#14b8a6")
  })

  it("set_marks needs photos and at least one change", () => {
    expect(parseSetMarks({ photos: ["a"] }).ok).toBe(false)
    expect(parseSetMarks({ photos: [], rating: 3 }).ok).toBe(false)
    expect(parseSetMarks({ photos: ["a"], rating: 6 }).ok).toBe(false)
    expect(parseSetMarks({ photos: [1], rating: 3 }).ok).toBe(false)
    const ok = parseSetMarks({ photos: ["a"], rating: 3, add_keywords: [" x ", ""] })
    expect(ok).toMatchObject({ ok: true, value: { rating: 3, addKeywords: ["x"], dryRun: false } })
  })

  it("apply_preset, set_adjustments and reset_edits", () => {
    expect(parseApplyPreset({ photos: ["a"] }).ok).toBe(false)
    expect(parseApplyPreset({ photos: ["a"], preset: "Warm" }).ok).toBe(true)
    expect(parseAdjust({ photos: ["a"], settings: {} }).ok).toBe(false)
    expect(parseAdjust({ photos: ["a"], settings: [] }).ok).toBe(false)
    expect(parseAdjust({ photos: ["a"], settings: { exposure: 1 } }).ok).toBe(true)
    expect(parsePhotos({ photos: ["a"], dry_run: "yes" }).ok).toBe(false)
  })

  it("export_photos keeps the folder inside the project", () => {
    expect(parseExport({ photos: ["a"] })).toMatchObject({
      ok: true,
      value: { format: "jpeg", target: "next_to_original" }
    })
    expect(parseExport({ photos: ["a"], format: "gif" }).ok).toBe(false)
    expect(parseExport({ photos: ["a"], target: "folder" }).ok).toBe(false)
    for (const bad of ["../out", "/etc", "a/../../b", "C:\\x", "a\\b", ".", ""])
      expect(parseExport({ photos: ["a"], target: "folder", folder: bad }).ok, bad).toBe(false)
    expect(parseExport({ photos: ["a"], target: "folder", folder: "exports/web" }).ok).toBe(true)
    expect(parseExport({ photos: ["a"], quality: 0 }).ok).toBe(false)
    expect(parseExport({ photos: ["a"], long_edge: 4 }).ok).toBe(false)
  })

  it("isSafeRelativePath", () => {
    expect(isSafeRelativePath("a/b")).toBe(true)
    expect(isSafeRelativePath("a/../b")).toBe(false)
    expect(isSafeRelativePath("a\0b")).toBe(false)
    for (const bad of ["/etc", "a//b", "a/", "../x", "a/./b", "a\\b", "C:/x", "C:x", "", "a/".repeat(600)])
      expect(isSafeRelativePath(bad), bad).toBe(false)
    expect(parseExport({ photos: ["a"], target: "folder", folder: "../out" }).ok).toBe(false)
  })
})

describe("photo helpers", () => {
  const images = [photo("a", { rating: 4, flag: "pick", keywords: ["Venue"] }), photo("b", { rating: 1 })]

  it("resolves by id or path, once each, and reports unknown refs", () => {
    const r = resolvePhotos(images, ["a", "shoot/a.jpg", "shoot/b.jpg", "zzz"])
    expect(r.found.map(i => i.id)).toEqual(["a", "b"])
    expect(r.unknown).toEqual(["zzz"])
  })

  it("filters", () => {
    const f = (o: object) =>
      images.filter(i => matchesPhotoFilter(i, { limit: 1, offset: 0, ...o }, false)).map(i => i.id)
    expect(f({ minRating: 3 })).toEqual(["a"])
    expect(f({ flag: "pick" })).toEqual(["a"])
    expect(f({ keyword: "venue" })).toEqual(["a"])
    expect(f({ hasEdits: true })).toEqual([])
  })

  it("compacts params for the audit log", () => {
    const c = compactParams({
      photos: Array.from({ length: 9 }, (_, i) => `p${i}`),
      s: "x".repeat(500),
      o: { a: 1, b: 2 },
      n: 3
    })
    expect(c.photos as unknown[]).toHaveLength(6)
    expect((c.s as string).length).toBeLessThan(300)
    expect(c.o).toBe("{a,b}")
    expect(c.n).toBe(3)
  })
})
