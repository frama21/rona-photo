import { describe, it, expect } from "bun:test"
import {
  builtinSmartKey,
  defaultSmartCollections,
  matchesRule,
  evaluateSmartCollection
} from "../../../project-db/helpers/smart-collection.helpers"
import { createDefaultEditSettings } from "../../../edit-settings/helpers/defaults.helpers"
import type { ImageRecord } from "../../../image-record/types"

function makeImage(overrides: Partial<ImageRecord>): ImageRecord {
  return {
    id: "test",
    fileName: "IMG_0001.jpg",
    relativePath: "IMG_0001.jpg",
    fileSize: 1000,
    mimeType: "image/jpeg",
    dimensions: { width: 6000, height: 4000 },
    captureDate: "2026-07-01T10:00:00.000Z",
    importDate: "2026-07-02T10:00:00.000Z",
    exif: { iso: 800, camera: "Canon EOS R5", lens: "RF 85mm F1.2" },
    rating: 3,
    colorLabel: "red",
    flag: "pick",
    keywords: ["bali", "sunset"],
    metadata: {},
    editSettings: createDefaultEditSettings(),
    masks: [],
    snapshots: [],
    history: [],
    historyIndex: -1,
    phash: "",
    isRaw: false,
    unsupported: false,
    missing: false,
    processed: true,
    ...overrides
  }
}

describe("matchesRule", () => {
  const img = makeImage({})

  it("compares ratings numerically", () => {
    expect(matchesRule(img, { field: "rating", op: "gte", value: 3 })).toBe(true)
    expect(matchesRule(img, { field: "rating", op: "gt", value: 3 })).toBe(false)
  })

  it("compares ISO from EXIF", () => {
    expect(matchesRule(img, { field: "iso", op: "gte", value: 3200 })).toBe(false)
    expect(matchesRule(makeImage({ exif: { iso: 6400 } }), { field: "iso", op: "gte", value: 3200 })).toBe(true)
  })

  it("matches strings case-insensitively with contains", () => {
    expect(matchesRule(img, { field: "lens", op: "contains", value: "85mm" })).toBe(true)
    expect(matchesRule(img, { field: "camera", op: "contains", value: "canon" })).toBe(true)
  })

  it("matches keywords", () => {
    expect(matchesRule(img, { field: "keyword", op: "contains", value: "sunset" })).toBe(true)
    expect(matchesRule(img, { field: "keyword", op: "contains", value: "jakarta" })).toBe(false)
  })

  it("matches booleans", () => {
    expect(matchesRule(img, { field: "processed", op: "eq", value: true })).toBe(true)
    expect(matchesRule(img, { field: "isRaw", op: "eq", value: true })).toBe(false)
  })
})

describe("evaluateSmartCollection", () => {
  const images = [
    makeImage({ id: "a", rating: 5, flag: "pick" }),
    makeImage({ id: "b", rating: 2, flag: "none" }),
    makeImage({ id: "c", rating: 4, flag: "reject" })
  ]

  it("match=all requires every rule", () => {
    const result = evaluateSmartCollection(images, {
      id: "s",
      name: "Great picks",
      match: "all",
      rules: [
        { field: "rating", op: "gte", value: 4 },
        { field: "flag", op: "eq", value: "pick" }
      ]
    })
    expect(result.map(i => i.id)).toEqual(["a"])
  })

  it("match=any requires one rule", () => {
    const result = evaluateSmartCollection(images, {
      id: "s",
      name: "Any",
      match: "any",
      rules: [
        { field: "rating", op: "gte", value: 4 },
        { field: "flag", op: "eq", value: "pick" }
      ]
    })
    expect(result.map(i => i.id).sort()).toEqual(["a", "c"])
  })

  it("returns empty for rule-less collections", () => {
    expect(evaluateSmartCollection(images, { id: "s", name: "Empty", match: "all", rules: [] })).toEqual([])
  })
})

describe("the other fields and comparisons", () => {
  const img = makeImage({ exif: { aperture: 2.8, focalLength: 85 } })

  it.each([
    [{ field: "colorLabel", op: "eq", value: "RED" }, true],
    [{ field: "colorLabel", op: "neq", value: "red" }, false],
    [{ field: "colorLabel", op: "eq", value: "custom" }, false],
    [{ field: "colorLabel", op: "neq", value: "custom" }, true],
    [{ field: "flag", op: "neq", value: "reject" }, true],
    [{ field: "aperture", op: "lt", value: 4 }, true],
    [{ field: "aperture", op: "lt", value: 2.8 }, false],
    [{ field: "focalLength", op: "lte", value: 85 }, true],
    [{ field: "focalLength", op: "lte", value: 84 }, false],
    [{ field: "fileName", op: "contains", value: "img_" }, true]
  ] as const)("%j is %s", (rule, expected) => {
    expect(matchesRule(img, rule)).toBe(expected)
  })

  it("a rule on `custom` matches any hex label and an old preset value still matches", () => {
    const hex = makeImage({ colorLabel: "#14b8a6" })
    expect(matchesRule(hex, { field: "colorLabel", op: "eq", value: "custom" })).toBe(true)
    expect(matchesRule(hex, { field: "colorLabel", op: "eq", value: "red" })).toBe(false)
    expect(matchesRule(hex, { field: "colorLabel", op: "neq", value: "custom" })).toBe(false)
    expect(matchesRule(img, { field: "colorLabel", op: "eq", value: "red" })).toBe(true)
    // a value this version does not know matches nothing, and does not throw
    expect(matchesRule(hex, { field: "colorLabel", op: "eq", value: "pink" })).toBe(false)
  })

  it("reads missing EXIF as zero or empty", () => {
    const bare = makeImage({ exif: {} })
    expect(matchesRule(bare, { field: "aperture", op: "eq", value: 0 })).toBe(true)
    expect(matchesRule(bare, { field: "focalLength", op: "eq", value: 0 })).toBe(true)
    expect(matchesRule(bare, { field: "lens", op: "eq", value: "" })).toBe(true)
  })
})

describe("built-in smart collections", () => {
  let next = 0
  const seeded = defaultSmartCollections(() => `id-${next++}`)

  it("seeds four collections with their own ids, each recognised as its built-in", () => {
    expect(seeded.map(c => c.id)).toEqual(["id-0", "id-1", "id-2", "id-3"])
    expect(seeded.map(builtinSmartKey)).toEqual(["picks", "four-plus-stars", "high-iso", "edited"])
  })

  it("treats a renamed or changed collection as the user's own", () => {
    const [picks] = seeded
    const [rule] = picks.rules
    for (const changed of [
      { ...picks, name: "Mine" },
      { ...picks, rules: [rule, rule] },
      { ...picks, rules: [{ ...rule, field: "rating" as const }] },
      { ...picks, rules: [{ ...rule, op: "neq" as const }] },
      { ...picks, rules: [{ ...rule, value: "reject" }] }
    ])
      expect(builtinSmartKey(changed)).toBeNull()
  })
})
