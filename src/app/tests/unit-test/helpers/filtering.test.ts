/** Grid/filmstrip filter + sort pipeline (SRS-BL-002/003/004). */
import { describe, it, expect } from "bun:test"
import { filterImages, sortImages, visibleImages } from "@/shared/services/catalog/helpers/filtering.helpers"
import { DEFAULT_FILTER } from "@/app/stores/catalog.store"
import { makeImageRecord } from "../../../../test/factories"

const imgs = [
  makeImageRecord("a", {
    fileName: "IMG_10.jpg",
    rating: 5,
    colorLabel: "red",
    flag: "pick",
    isRaw: true,
    captureDate: "2026-01-03",
    importDate: "2026-02-01",
    keywords: ["Trip/Bali"],
    exif: { camera: "Sony A7", lens: "35mm" }
  }),
  makeImageRecord("b", {
    fileName: "IMG_2.jpg",
    rating: 2,
    colorLabel: "green",
    flag: "reject",
    captureDate: "2026-01-01",
    importDate: "2026-02-03",
    metadata: { title: "Sunset", caption: "over the bay" }
  }),
  makeImageRecord("c", {
    fileName: "IMG_1.jpg",
    rating: 3,
    colorLabel: "none",
    flag: "none",
    captureDate: "2026-01-02",
    importDate: "2026-02-02",
    editedAt: "2026-03-01"
  })
]
const f = (over = {}) => ({ ...DEFAULT_FILTER, ...over })
const ids = (r: { id: string }[]) => r.map(i => i.id)

describe("filterImages", () => {
  it("default filter keeps everything", () => {
    expect(filterImages(imgs, f(), [], [])).toHaveLength(3)
  })

  it("minRating, labels, flags, hideRejected and file type combine (AND)", () => {
    expect(ids(filterImages(imgs, f({ minRating: 3 }), [], []))).toEqual(["a", "c"])
    expect(ids(filterImages(imgs, f({ labels: ["red", "green"] }), [], []))).toEqual(["a", "b"])
    expect(ids(filterImages(imgs, f({ flags: ["pick", "none"] }), [], []))).toEqual(["a", "c"])
    expect(ids(filterImages(imgs, f({ hideRejected: true }), [], []))).toEqual(["a", "c"])
    expect(ids(filterImages(imgs, f({ fileType: "raw" }), [], []))).toEqual(["a"])
    expect(ids(filterImages(imgs, f({ fileType: "non-raw", minRating: 3 }), [], []))).toEqual(["c"])
  })

  it("`custom` matches every hex label, beside presets and none", () => {
    const withHex = [
      ...imgs,
      makeImageRecord("d", { colorLabel: "#14b8a6" }),
      makeImageRecord("e", { colorLabel: "#ff00aa" })
    ]
    expect(ids(filterImages(withHex, f({ labels: ["custom"] }), [], []))).toEqual(["d", "e"])
    expect(ids(filterImages(withHex, f({ labels: ["custom", "red", "none"] }), [], []))).toEqual([
      "a",
      "c",
      "d",
      "e"
    ])
    expect(ids(filterImages(withHex, f({ labels: ["blue"] }), [], []))).toEqual([])
  })

  it("search is case-insensitive over name, keywords, camera, lens, title and caption; blank is ignored", () => {
    for (const [q, want] of [
      ["img_10", "a"],
      ["BALI", "a"],
      ["sony", "a"],
      ["35MM", "a"],
      ["sunset", "b"],
      ["the bay", "b"]
    ] as const)
      expect(ids(filterImages(imgs, f({ search: q }), [], []))).toEqual([want])
    expect(filterImages(imgs, f({ search: "   " }), [], [])).toHaveLength(3)
  })

  it("collection restricts to its members; an unknown collection id is ignored", () => {
    const cols = [{ id: "c1", name: "x", imageIds: ["b", "c"], createdAt: "" }]
    expect(ids(filterImages(imgs, f({ collectionId: "c1" }), cols, []))).toEqual(["b", "c"])
    expect(filterImages(imgs, f({ collectionId: "gone" }), cols, [])).toHaveLength(3)
  })

  it("smart collection filters by its rules", () => {
    const sc = {
      id: "s",
      name: "5★",
      match: "all" as const,
      rules: [{ field: "rating" as const, op: "gte" as const, value: 4 }]
    }
    expect(ids(filterImages(imgs, f({ smartCollectionId: "s" }), [], [sc]))).toEqual(["a"])
  })
})

describe("sortImages", () => {
  const s = (field: never, direction: "asc" | "desc") => ids(sortImages(imgs, { field, direction }))

  it("sorts by capture date, import date and rating in both directions", () => {
    expect(s("captureDate" as never, "asc")).toEqual(["b", "c", "a"])
    expect(s("captureDate" as never, "desc")).toEqual(["a", "c", "b"])
    expect(s("importDate" as never, "asc")).toEqual(["a", "c", "b"])
    expect(s("rating" as never, "desc")).toEqual(["a", "c", "b"])
  })

  it("file names sort naturally (IMG_2 before IMG_10)", () => {
    expect(s("fileName" as never, "asc")).toEqual(["c", "b", "a"])
  })

  it("edit time falls back to import time for never-edited photos", () => {
    expect(s("editTime" as never, "asc")).toEqual(["a", "b", "c"])
  })

  it("does not mutate its input, and custom order outside a collection keeps input order", () => {
    const copy = [...imgs]
    sortImages(imgs, { field: "rating", direction: "asc" })
    expect(imgs).toEqual(copy)
    expect(s("custom" as never, "asc")).toEqual(["a", "b", "c"])
  })
})

describe("visibleImages", () => {
  const cols = [{ id: "c1", name: "M", imageIds: ["c", "a", "b"], createdAt: "" }]

  it("manual order follows the collection's imageIds (asc/desc)", () => {
    expect(
      ids(visibleImages(imgs, f({ collectionId: "c1" }), { field: "custom", direction: "asc" }, cols, []))
    ).toEqual(["c", "a", "b"])
    expect(
      ids(visibleImages(imgs, f({ collectionId: "c1" }), { field: "custom", direction: "desc" }, cols, []))
    ).toEqual(["b", "a", "c"])
  })

  it("filters first, then sorts", () => {
    expect(
      ids(visibleImages(imgs, f({ minRating: 3 }), { field: "captureDate", direction: "asc" }, [], []))
    ).toEqual(["c", "a"])
  })
})
