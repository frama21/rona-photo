/** Catalog slice behaviour of v1.3.0 (SRS-BL-002/003/004/007, SRS-LIB-005). Contract for the store split (WP-1.4). */
import { describe, it, expect, beforeEach, afterEach, vi } from "bun:test"
import { resetStore } from "../../../../test/store-test-utils"
import { on } from "@/shared/events"
import { makeImageRecord } from "../../../../test/factories"

const ids = ["a", "b", "c", "d", "e"]
let store: ReturnType<typeof resetStore>
const cat = () => store.getState().catalog
beforeEach(() => {
  vi.useFakeTimers()
  store = resetStore(ids)
})
afterEach(() => vi.useRealTimers())

describe("project lifecycle", () => {
  it("setProject activates the first image, clears selection and filter", () => {
    expect(cat().activeImageId).toBe("a")
    expect(cat().selectedImageIds).toEqual([])
    expect(cat().filter.minRating).toBe(0)
  })

  it("closeProject empties the catalog and tells Develop every photo is gone", () => {
    const seen: unknown[] = []
    const off = on("images-removed", p => void seen.push(p))
    cat().closeProject()
    off()
    expect(cat().projectId).toBeNull()
    expect(cat().images).toEqual([])
    expect(seen).toEqual([{ ids: [], all: true }])
  })

  it("addImages appends and only activates when nothing was active", () => {
    cat().addImages([makeImageRecord("z")], "p1")
    expect(cat().images.at(-1)?.id).toBe("z")
    expect(cat().activeImageId).toBe("a")
  })

  it("removeImages cleans selection, collections, active image and thumb signatures, and reports the removal", () => {
    const c = cat().createCollection("Best")
    cat().addToCollection(["a", "b"], c)
    cat().setThumbSig("a", "sig")
    cat().selectAll(["a", "b"])
    const seen: unknown[] = []
    const off = on("images-removed", p => void seen.push(p))
    cat().removeImages(["a"])
    off()
    expect(cat().images.map(i => i.id)).toEqual(["b", "c", "d", "e"])
    expect(cat().selectedImageIds).toEqual(["b"])
    expect(cat().collections[0].imageIds).toEqual(["b"])
    expect(cat().activeImageId).toBe("b")
    expect(seen).toEqual([{ ids: ["a"] }])
    expect(cat().thumbSigs).not.toHaveProperty("a")
  })
})

describe("selection semantics", () => {
  it("selectImage replaces; toggleSelection adds/removes and moves the anchor", () => {
    cat().selectImage("a")
    cat().toggleSelection("c")
    expect(cat().selectedImageIds).toEqual(["a", "c"])
    expect(cat().activeImageId).toBe("c")
    cat().toggleSelection("a")
    expect(cat().selectedImageIds).toEqual(["c"])
  })

  it("rangeSelectTo extends from the active image in either direction, keeping earlier picks", () => {
    cat().selectImage("b")
    cat().rangeSelectTo("d", ids)
    expect(cat().selectedImageIds).toEqual(["b", "c", "d"])
    cat().setActiveImage("d")
    cat().rangeSelectTo("a", ids)
    expect(new Set(cat().selectedImageIds)).toEqual(new Set(["a", "b", "c", "d"]))
  })

  it("rangeSelectTo ignores an id that is not visible", () => {
    cat().selectImage("b")
    cat().rangeSelectTo("zzz", ids)
    expect(cat().selectedImageIds).toEqual(["b"])
  })

  it("setActiveImage selects it only when it is not already selected", () => {
    cat().selectAll(["a", "b"])
    cat().setActiveImage("b")
    expect(cat().selectedImageIds).toEqual(["a", "b"])
    cat().setActiveImage("e")
    expect(cat().selectedImageIds).toEqual(["e"])
  })

  it("selectAll / clearSelection", () => {
    cat().selectAll(ids)
    expect(cat().selectedImageIds).toHaveLength(5)
    cat().clearSelection()
    expect(cat().selectedImageIds).toEqual([])
  })
})

describe("organisation", () => {
  it("rating, label and flag apply to every id given", () => {
    cat().setRating(["a", "b"], 4)
    cat().setColorLabel(["b"], "green")
    cat().setFlag(["c"], "reject")
    const by = (id: string) => cat().images.find(i => i.id === id)!
    expect([by("a").rating, by("b").rating, by("c").rating]).toEqual([4, 4, 0])
    expect(by("b").colorLabel).toBe("green")
    expect(by("c").flag).toBe("reject")
  })

  it("a hex label is kept, and a value that is not a label clears it", () => {
    cat().setColorLabel(["a"], "#14b8a6")
    expect(cat().images.find(i => i.id === "a")!.colorLabel).toBe("#14b8a6")
    cat().setColorLabel(["a"], "#14B8A6" as never)
    expect(cat().images.find(i => i.id === "a")!.colorLabel).toBe("none")
  })

  it("keywords are trimmed, de-duplicated and removable", () => {
    cat().addKeywords(["a"], [" sea ", "sea", "", "sky"])
    expect(cat().images[0].keywords).toEqual(["sea", "sky"])
    cat().removeKeyword(["a"], "sea")
    expect(cat().images[0].keywords).toEqual(["sky"])
  })
})

describe("collections and keyword sets", () => {
  it("create / rename / add (no duplicates) / remove / delete", () => {
    const id = cat().createCollection("Trip")
    cat().renameCollection(id, "Bali")
    cat().addToCollection(["a", "b", "a"], id)
    expect(cat().collections[0]).toMatchObject({ name: "Bali", imageIds: ["a", "b"] })
    cat().removeFromCollection(["a"], id)
    expect(cat().collections[0].imageIds).toEqual(["b"])
    cat().setFilter({ collectionId: id })
    cat().deleteCollection(id)
    expect(cat().collections).toEqual([])
    expect(cat().filter.collectionId).toBeNull()
  })

  it("reorderCollections follows the given order and appends the ones left out", () => {
    const x = cat().createCollection("X")
    const y = cat().createCollection("Y")
    const z = cat().createCollection("Z")
    cat().reorderCollections([z, x])
    expect(cat().collections.map(c => c.id)).toEqual([z, x, y])
  })

  it("reorderInCollection moves the dragged photo into the target slot", () => {
    const id = cat().createCollection("M")
    cat().addToCollection(["a", "b", "c", "d"], id)
    cat().reorderInCollection(id, "d", "b")
    expect(cat().collections[0].imageIds).toEqual(["a", "d", "b", "c"])
    cat().reorderInCollection(id, "a", "a")
    cat().reorderInCollection(id, "a", "nope")
    expect(cat().collections[0].imageIds).toEqual(["a", "d", "b", "c"])
  })

  it("smart collections: create, reorder, delete resets an active smart filter", () => {
    cat().createSmartCollection({ id: "s1", name: "5★", match: "all", rules: [] })
    cat().createSmartCollection({ id: "s2", name: "RAW", match: "all", rules: [] })
    cat().reorderSmartCollections(["s2"])
    expect(cat().smartCollections.map(s => s.id)).toEqual(["s2", "s1"])
    cat().setFilter({ smartCollectionId: "s1" })
    cat().deleteSmartCollection("s1")
    expect(cat().filter.smartCollectionId).toBeNull()
  })

  it("keyword sets are trimmed and de-duplicated on create and update", () => {
    const id = cat().createKeywordSet("Travel", [" a ", "a", "", "b"])
    expect(cat().keywordSets[0].keywords).toEqual(["a", "b"])
    cat().updateKeywordSet(id, { name: "T2", keywords: ["x", "x", " y"] })
    expect(cat().keywordSets[0]).toMatchObject({ name: "T2", keywords: ["x", "y"] })
    cat().deleteKeywordSet(id)
    expect(cat().keywordSets).toEqual([])
  })

  it("project presets and export presets can be added and deleted", () => {
    cat().addPreset({ id: "p", name: "P", folder: "f", category: "user", createdAt: "", panels: [], settings: {} })
    cat().addExportPreset({ id: "e", name: "E", settings: {} as never })
    cat().deletePreset("p")
    cat().deleteExportPreset("e")
    expect([cat().presets.length, cat().exportPresets.length]).toEqual([0, 0])
  })
})

describe("sync edits (FR-PRE-003)", () => {
  beforeEach(() => {
    cat().updateImage("a", { editSettings: { ...cat().images[0].editSettings, exposure: 1.5, contrast: 30 } })
  })

  it("copies the chosen panels to the targets and marks them edited; never the source", () => {
    cat().syncSettings("a", ["a", "b"], ["light"])
    const b = cat().images.find(i => i.id === "b")!
    expect(b.editSettings.exposure).toBe(1.5)
    expect(b.processed).toBe(true)
    expect(b.editedAt).toBeTruthy()
    expect(cat().images.find(i => i.id === "c")!.editSettings.exposure).toBe(0)
  })

  it("by default skips crop and retouch", () => {
    const a = cat().images[0]
    cat().updateImage("a", {
      editSettings: { ...a.editSettings, crop: { ...a.editSettings.crop, enabled: true } }
    })
    cat().syncSettings("a", ["b"])
    expect(cat().images.find(i => i.id === "b")!.editSettings.crop.enabled).toBe(false)
  })

  it("records a history step on each target, so Develop's undo steps back over exactly the sync", () => {
    cat().syncSettings("a", ["a", "b"], ["light"])
    const b = cat().images.find(i => i.id === "b")!
    expect(b.history.at(-1)!.label).toMatch(/^Sync Settings from /)
    expect(b.history.at(-1)!.settings.exposure).toBe(1.5)
    expect(b.historyIndex).toBe(b.history.length - 1)
    expect(cat().images[0].history).toHaveLength(0) // the source is untouched
  })

  it("undoLastBatch restores every target (settings and history) and is one level", () => {
    const before = cat().images.find(i => i.id === "b")!
    cat().syncSettings("a", ["a", "b", "c"], ["light"])
    expect(cat().undoLastBatch()).toEqual({ undone: 2, skipped: 0 })
    expect(cat().images.find(i => i.id === "b")).toEqual(before)
    expect(cat().undoLastBatch()).toEqual({ undone: 0, skipped: 0 })
  })

  it("undoLastBatch keeps a rating, flag and keywords set after the batch", () => {
    cat().syncSettings("a", ["b"], ["light"])
    cat().setRating(["b"], 4)
    cat().setFlag(["b"], "pick")
    cat().undoLastBatch()
    const b = cat().images.find(i => i.id === "b")!
    expect(b).toMatchObject({ rating: 4, flag: "pick", history: [] })
    expect(b.editSettings.exposure).toBe(0)
  })

  it("undoLastBatch leaves a photo that was edited again and reports it as skipped", () => {
    cat().syncSettings("a", ["b", "c"], ["light"])
    vi.advanceTimersByTime(1000)
    const b = cat().images.find(i => i.id === "b")!
    cat().updateImage("b", {
      editSettings: { ...b.editSettings, contrast: 30 },
      editedAt: new Date().toISOString()
    })
    const seen: unknown[] = []
    const off = on("images-changed", p => void seen.push(p))
    expect(cat().undoLastBatch()).toEqual({ undone: 1, skipped: 1 })
    off()
    expect(cat().images.find(i => i.id === "b")!.editSettings).toMatchObject({ contrast: 30, exposure: 1.5 })
    expect(cat().images.find(i => i.id === "c")!.editSettings.exposure).toBe(0)
    expect(seen).toEqual([{ ids: ["c"] }])
  })

  it("undoLastBatch does not count photos the exposure match passed over", () => {
    const exif = { iso: 100, aperture: 4, shutter: 1 / 125 }
    cat().updateImage("a", { exif })
    cat().updateImage("b", { exif: { ...exif, iso: 200 } })
    cat().matchTotalExposures("a", ["a", "b", "c"])
    expect(cat().undoLastBatch()).toEqual({ undone: 1, skipped: 0 })
  })

  it("reports the targets so an open editor can reload them", () => {
    const seen: unknown[] = []
    const off = on("images-changed", p => void seen.push(p))
    cat().syncSettings("a", ["b"], ["light"])
    off()
    expect(seen).toEqual([{ ids: ["b"] }])
  })

  it("matchTotalExposures skips photos without metering EXIF and matches the rest", () => {
    const exif = { iso: 100, aperture: 4, shutter: 1 / 125 }
    cat().updateImage("a", { exif })
    cat().updateImage("b", { exif: { iso: 200, aperture: 4, shutter: 1 / 125 } })
    const r = cat().matchTotalExposures("a", ["a", "b", "c"])
    expect(r).toEqual({ matched: 1, skipped: 1 })
    expect(cat().images.find(i => i.id === "b")!.editSettings.exposure).toBeLessThan(
      cat().images[0].editSettings.exposure
    )
    expect(cat().matchTotalExposures("missing", ["b"])).toEqual({ matched: 0, skipped: 0 })
  })
})

describe("filter, sort, view", () => {
  it("filter merges and resets; sort and view are independent", () => {
    cat().setFilter({ minRating: 3, labels: ["red"] })
    expect(cat().filter).toMatchObject({ minRating: 3, labels: ["red"], search: "" })
    cat().resetFilter()
    expect(cat().filter.minRating).toBe(0)
    cat().setSort({ direction: "asc" })
    expect(cat().sort).toEqual({ field: "importDate", direction: "asc" })
    cat().setView("survey")
    cat().setGridThumbSize("large")
    expect([cat().view, cat().gridThumbSize]).toEqual(["survey", "large"])
  })
})
