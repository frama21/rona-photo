/** The dev-only demo catalog seeder: records, numbering, batching, progress and the shared thumbnails. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { makeImageRecord } from "@/test/factories"
import { useAppStore } from "@/app/stores"
import { COLOR_LABELS } from "@/core/entities/image-record"
import { storage } from "@/core/storage/services"
import { seedDemoCatalog } from "@/shared/services/catalog/dev"
import {
  APERTURE_POOL,
  BATCH_SIZE,
  CAMERA_POOL,
  FOCAL_POOL,
  HUE_BUCKETS,
  KEYWORD_POOL,
  RATING_WEIGHTS,
  SHUTTER_POOL,
  THUMB_LIMIT,
  TWO_YEARS_MS
} from "@/shared/services/catalog/dev/constants/seed-demo.constants"

const catalog = () => useAppStore.getState().catalog
const writeAsset = vi.fn<(...args: unknown[]) => Promise<void>>(async () => undefined)

/**
 * Opens a project holding `ids` as its photos.
 * @param ids - The ids of the existing photos (named `<id>.jpg`).
 * @param names - Optional file names for them, in order.
 */
function openProject(ids: string[] = [], names: string[] = []) {
  useAppStore.setState(useAppStore.getInitialState(), true)
  catalog().setProject({
    id: "p1",
    name: "Test",
    mode: "opfs",
    settings: { mode: "opfs", previewResolution: 1920, writeSidecars: true },
    createdAt: "2026-01-01T00:00:00.000Z",
    images: ids.map((id, i) => makeImageRecord(id, names[i] ? { fileName: names[i] } : {})),
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: [],
    thumbSigs: {}
  })
}

/** An OffscreenCanvas whose JPEG is a recognisable blob; `makeContext` decides what `getContext` returns. */
function stubCanvas(makeContext: () => unknown = () => canvasContext()) {
  const blobs: Blob[] = []
  class FakeCanvas {
    constructor(
      readonly width: number,
      readonly height: number
    ) {}
    getContext() {
      return makeContext()
    }
    async convertToBlob(opts: { type: string; quality: number }) {
      const blob = new Blob([`hue-${blobs.length}`], { type: opts.type })
      blobs.push(blob)
      return blob
    }
  }
  stubGlobal("OffscreenCanvas", FakeCanvas)
  return blobs
}

/**
 * A 2D context that records its fill styles.
 * @returns The context.
 */
function canvasContext() {
  return {
    fillStyle: "",
    fillRect: () => undefined,
    beginPath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    closePath: () => undefined,
    fill: () => undefined
  }
}

beforeEach(() => {
  openProject()
  writeAsset.mockClear()
  vi.spyOn(storage, "writeAsset").mockImplementation(writeAsset as unknown as typeof storage.writeAsset)
})
afterEach(() => {
  unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("seedDemoCatalog", () => {
  it("refuses to run without an open project", async () => {
    useAppStore.setState(useAppStore.getInitialState(), true)
    await expect(seedDemoCatalog(5)).rejects.toThrow("No project open")
  })

  it("adds nothing for a count below one", async () => {
    stubCanvas()
    for (const count of [0, -3, 0.9, Number.NaN]) await seedDemoCatalog(count)
    expect(catalog().images).toHaveLength(0)
    expect(writeAsset).not.toHaveBeenCalled()
  })

  it("adds the whole part of a fractional count and reports the running total", async () => {
    stubCanvas()
    const progress = vi.fn<(done: number) => void>()
    await seedDemoCatalog(3.9, progress)
    expect(catalog().images).toHaveLength(3)
    expect(progress.mock.calls).toEqual([[3]])
  })

  it("numbers new photos after the demo photos already in the project, ignoring other files", async () => {
    stubCanvas()
    openProject(["a", "b", "c"], ["DEMO_000001.jpg", "DEMO_000002.jpg", "holiday.jpg"])
    await seedDemoCatalog(2)
    expect(catalog().images.map(i => i.fileName)).toEqual([
      "DEMO_000001.jpg",
      "DEMO_000002.jpg",
      "holiday.jpg",
      "DEMO_000003.jpg",
      "DEMO_000004.jpg"
    ])
  })

  it("makes believable records with unique ids that fit the catalog's value sets", async () => {
    stubCanvas()
    const now = Date.now()
    await seedDemoCatalog(BATCH_SIZE * 2) // enough draws to meet every rating, flag, label and keyword branch
    const images = catalog().images
    expect(images).toHaveLength(BATCH_SIZE * 2)
    expect(new Set(images.map(i => i.id)).size).toBe(images.length)
    expect(images[0]).toMatchObject({
      fileName: "DEMO_000001.jpg",
      relativePath: "DEMO_000001.jpg",
      mimeType: "image/jpeg",
      dimensions: { width: 6000, height: 4000 },
      unsupported: false,
      missing: false,
      historyIndex: -1
    })
    expect(new Set(images.map(i => i.flag))).toEqual(new Set(["none", "pick", "reject"]))
    expect<unknown>(new Set(images.map(i => i.rating))).toEqual(
      new Set<number>(RATING_WEIGHTS.map((_, rating) => rating))
    )
    expect(new Set(images.map(i => i.colorLabel))).toEqual(new Set(["none", ...COLOR_LABELS]))
    expect(images.some(i => i.keywords.length === 0)).toBe(true)
    expect(images.some(i => i.processed && i.editedAt)).toBe(true)
    expect(images.some(i => !i.processed && i.editedAt === undefined)).toBe(true)
    expect(images.some(i => i.isRaw)).toBe(true)
    for (const image of images) {
      expect(image.phash).toMatch(/^[0-9a-f]{16}$/)
      expect(image.keywords.length).toBeLessThanOrEqual(3)
      expect(new Set(image.keywords).size).toBe(image.keywords.length)
      for (const keyword of image.keywords) expect(KEYWORD_POOL).toContain(keyword)
      expect(image.fileSize).toBeGreaterThanOrEqual(2_000_000)
      expect(image.fileSize).toBeLessThanOrEqual(40_000_000)
      const body = CAMERA_POOL.find(c => c.camera === image.exif.camera)!
      expect(body.lenses).toContain(image.exif.lens!)
      expect(APERTURE_POOL).toContain(image.exif.aperture!)
      expect(SHUTTER_POOL).toContain(image.exif.shutter!)
      expect(FOCAL_POOL).toContain(image.exif.focalLength!)
      expect(image.exif.iso! % 50).toBe(0)
      expect(image.exif.iso!).toBeGreaterThanOrEqual(100)
      expect(image.exif.iso!).toBeLessThanOrEqual(12800)
      expect(image.exif.dateTime).toBe(image.captureDate)
      expect(now - Date.parse(image.captureDate)).toBeLessThanOrEqual(TWO_YEARS_MS + 1000)
      expect(Date.parse(image.captureDate)).toBeLessThanOrEqual(Date.parse(image.importDate))
    }
  })

  it("adds the photos in batches of BATCH_SIZE and reports after each", async () => {
    stubCanvas()
    const progress = vi.fn<(done: number) => void>()
    const sizes: number[] = []
    const unsubscribe = useAppStore.subscribe(s => sizes.push(s.catalog.images.length))
    await seedDemoCatalog(BATCH_SIZE + 1, progress)
    unsubscribe()
    expect(progress.mock.calls).toEqual([[BATCH_SIZE], [BATCH_SIZE + 1]])
    expect(sizes).toEqual([BATCH_SIZE, BATCH_SIZE + 1])
  })

  it("falls back to no stars when the rating roll lands exactly on the total", async () => {
    stubCanvas()
    let draw = 0
    // The 10th draw of a record is its rating (capture date, processed, size, six EXIF picks, then the rating);
    // 0.45 everywhere else gives one star and no keywords, labels or flags.
    vi.spyOn(Math, "random").mockImplementation(() => (++draw === 10 ? 1 : 0.45))
    await seedDemoCatalog(2)
    expect(catalog().images.map(i => i.rating)).toEqual([0, 1])
  })
})

describe("demo thumbnails", () => {
  it("gives every photo all three display sizes, cycling through one tiny JPEG per hue", async () => {
    const blobs = stubCanvas()
    await seedDemoCatalog(HUE_BUCKETS + 1)
    expect(blobs).toHaveLength(HUE_BUCKETS)
    expect(writeAsset).toHaveBeenCalledTimes((HUE_BUCKETS + 1) * 3)
    const images = catalog().images
    expect(writeAsset.mock.calls.slice(0, 3)).toEqual(
      ["sm", "md", "lg"].map(size => ["p1", "thumbnails", `${images[0].id}.jpg`, blobs[0], size])
    )
    const last = writeAsset.mock.calls.at(-1)!
    expect(last).toEqual(["p1", "thumbnails", `${images[HUE_BUCKETS].id}.jpg`, blobs[0], "lg"]) // wrapped around to hue 0
  })

  it("past the skip threshold only the first THUMB_LIMIT photos get them", async () => {
    stubCanvas()
    await seedDemoCatalog(2001)
    expect(catalog().images).toHaveLength(2001)
    expect(writeAsset).toHaveBeenCalledTimes(THUMB_LIMIT * 3)
  })

  it("writes none without OffscreenCanvas, and none when a 2D context is unavailable", async () => {
    stubGlobal("OffscreenCanvas", undefined)
    await seedDemoCatalog(2)
    stubCanvas(() => null)
    await seedDemoCatalog(2)
    expect(catalog().images).toHaveLength(4)
    expect(writeAsset).not.toHaveBeenCalled()
  })
})
