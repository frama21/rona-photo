/** The staged import (ADR-0028): in-order insertion in growing batches, bounded concurrency, dedupe before insert, cancel. */
import { describe, it, expect, vi, beforeEach } from "vitest"

const writeAsset = vi.fn(async () => undefined)
const deleteAssetsFor = vi.fn(async () => undefined)
vi.mock("@/core/storage/services/storage.service", () => ({
  initStorage: async () => undefined,
  storage: {
    writeAsset: (...a: unknown[]) => writeAsset(...(a as [])),
    deleteAssetsFor: (...a: unknown[]) => deleteAssetsFor(...(a as [])),
    releaseUrls: vi.fn(),
    kv: { get: vi.fn(async () => []), set: vi.fn(async () => undefined) }
  }
}))

/** Decoder stand-in: latency per file is set by its name (`slow-*`), the hash by `dupe-*`. */
let inFlight = 0
let maxInFlight = 0
vi.mock("@/core/codecs/decode/services/decode-image.service", () => ({
  isRawFile: (name: string) => name.endsWith(".CR2"),
  UnsupportedFormatError: class extends Error {},
  decodeImageFile: async (file: File) => {
    inFlight++
    maxInFlight = Math.max(maxInFlight, inFlight)
    await new Promise(r => setTimeout(r, file.name.startsWith("slow") ? 30 : 5))
    inFlight--
    if (file.name.startsWith("bad")) throw new Error("boom")
    return { bitmap: { close() {}, width: 8, height: 8 }, width: 8, height: 8 }
  }
}))
vi.mock("@/core/codecs/decode/helpers/thumbnail-generator.helpers", () => ({
  generateThumbnails: async () => [{ name: "sm", blob: new Blob(["x"]), width: 1, height: 1 }]
}))
/** Hashes handed out in order (one per imported photo); empty = every photo gets the all-zero hash. */
const hashes = vi.hoisted(() => ({ queue: [] as string[] }))
vi.mock("@/core/codecs/decode/helpers/phash.helpers", () => ({
  computePHash: () => hashes.queue.shift() ?? "0000000000000000"
}))
vi.mock("@/core/codecs/exif/helpers/extract-exif.helpers", () => ({ extractExif: async () => ({}) }))
const concurrency = vi.hoisted(() => ({ value: 2 }))
vi.mock("@/shared/services/catalog/helpers/import-profile.helpers", () => ({
  importProfile: () => ({ concurrency: concurrency.value })
}))
const warm = vi.fn()
vi.mock("@/shared/services/processing/services/warmup.service", () => ({
  warmLinearCaches: (...a: unknown[]) => warm(...a)
}))
vi.mock("@/shared/services/catalog/services/project.service", () => ({
  refreshRecentCount: async () => undefined,
  onProjectSwitch: () => undefined
}))

import { useAppStore } from "@/app/stores"
import { importFiles } from "@/shared/services/catalog"

const scanned = (names: string[]) =>
  names.map(n => ({ relativePath: n, file: new File(["x"], n, { type: "image/jpeg" }) }))

beforeEach(() => {
  vi.clearAllMocks()
  inFlight = 0
  maxInFlight = 0
  concurrency.value = 2
  useAppStore.setState(useAppStore.getInitialState(), true)
  useAppStore.getState().catalog.setProject({
    id: "p1",
    name: "P",
    mode: "directory",
    settings: { mode: "directory", previewResolution: 1920, writeSidecars: false },
    createdAt: "",
    images: [],
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: []
  } as never)
})

describe("importFiles", () => {
  it("decodes no RAW in the background, except to render the edits a sidecar brought (ADR-0033)", async () => {
    const sidecar = new File([JSON.stringify({ app: "RONA", rating: 3 })], "b.rona.json")
    const files = [...scanned(["a.CR2"]), { ...scanned(["b.CR2"])[0], sidecar: { rona: sidecar } }]
    await importFiles(files)
    const edited = useAppStore.getState().catalog.images.find(i => i.fileName === "b.CR2")!
    expect(warm).toHaveBeenCalledTimes(1)
    expect(warm).toHaveBeenCalledWith([edited.id], expect.any(String))
    warm.mockClear()
    await importFiles(scanned(["c.CR2", "d.CR2"]))
    expect(warm).not.toHaveBeenCalled()
  })

  it("adds photos in file order even when a later one finishes first, and flushes in growing batches", async () => {
    const adds: string[][] = []
    const original = useAppStore.getState().catalog.addImages
    useAppStore.setState(s => {
      s.catalog.addImages = records => {
        adds.push(records.map(r => r.fileName))
        original(records)
      }
    })
    const names = ["slow-1.jpg", "b.jpg", "c.jpg", "d.jpg", "e.jpg", "f.jpg", "g.jpg", "h.jpg"]
    const summary = await importFiles(scanned(names))
    expect(summary.imported).toBe(8)
    expect(adds.flat()).toEqual(names)
    expect(adds.map(a => a.length)).toEqual([1, 2, 4, 1])
    expect(useAppStore.getState().catalog.images.map(i => i.fileName)).toEqual(names)
  })

  it("processes at most `concurrency` photos at once", async () => {
    await importFiles(scanned(Array.from({ length: 10 }, (_, i) => `f${i}.jpg`)))
    expect(maxInFlight).toBe(2)
    inFlight = 0
    maxInFlight = 0
    concurrency.value = 1
    await importFiles(scanned(Array.from({ length: 4 }, (_, i) => `g${i}.jpg`)))
    expect(maxInFlight).toBe(1)
  })

  it("checks duplicates before a photo is inserted, so none reaches the catalog", async () => {
    const summary = await importFiles(scanned(["a.jpg", "b.jpg", "c.jpg"]), { skipDuplicates: true })
    // The stub gives every photo the same hash: only the first is kept.
    expect(summary.imported).toBe(1)
    expect(summary.skippedDuplicates).toBe(2)
    expect(useAppStore.getState().catalog.images).toHaveLength(1)
    expect(deleteAssetsFor).toHaveBeenCalledTimes(2)
  })

  it("skips a near match within two bits, and keeps one that differs by more", async () => {
    concurrency.value = 1
    // 0 bits: first photo. 2 bits from it: skipped. 3 bits from it: kept.
    hashes.queue = ["0000000000000000", "0000000000000003", "0000000000000007"]
    const summary = await importFiles(scanned(["a.jpg", "b.jpg", "c.jpg"]), { skipDuplicates: true })
    expect(summary.imported).toBe(2)
    expect(summary.skippedDuplicates).toBe(1)
  })

  it("keeps near matches when duplicates are not being skipped", async () => {
    concurrency.value = 1
    hashes.queue = ["0000000000000000", "0000000000000001"]
    const summary = await importFiles(scanned(["a.jpg", "b.jpg"]))
    expect(summary.imported).toBe(2)
  })

  it("a failing file is reported and does not stop the rest", async () => {
    const summary = await importFiles(scanned(["a.jpg", "bad.jpg", "c.jpg"]))
    expect(summary.imported).toBe(2)
    expect(summary.errors).toEqual([{ file: "bad.jpg", message: "boom" }])
  })

  it("cancel keeps what was added, discards the photo in flight and leaves the status bar clean", async () => {
    const controller = new AbortController()
    const original = useAppStore.getState().catalog.addImages
    useAppStore.setState(s => {
      s.catalog.addImages = records => {
        original(records)
        controller.abort() // the user cancels as soon as the first photos appear
      }
    })
    const names = Array.from({ length: 12 }, (_, i) => `n${i}.jpg`)
    const summary = await importFiles(scanned(names), { signal: controller.signal })
    const added = useAppStore.getState().catalog.images
    expect(summary.cancelled).toBe(true)
    expect(added.length).toBeGreaterThan(0)
    expect(added.length).toBeLessThan(12)
    // Files written for photos that never made it into the catalog are removed again.
    expect(deleteAssetsFor).toHaveBeenCalled()
    expect(useAppStore.getState().status.operations.some(o => o.state === "running")).toBe(false)
  })

  it("an already-aborted signal imports nothing", async () => {
    const controller = new AbortController()
    controller.abort()
    const summary = await importFiles(scanned(["a.jpg", "b.jpg"]), { signal: controller.signal })
    expect(summary.cancelled).toBe(true)
    expect(useAppStore.getState().catalog.images).toHaveLength(0)
  })

  it("reports honest progress: a count, and a time left once the pace is known", async () => {
    const labels: string[] = []
    const unsub = useAppStore.subscribe(s => {
      const op = s.status.operations.find(o => o.id.startsWith("import-"))
      if (op) labels.push(op.label)
    })
    await importFiles(scanned(Array.from({ length: 6 }, (_, i) => `p${i}.jpg`)))
    unsub()
    expect(labels[0]).toMatch(/0.*6/)
    expect(labels.some(l => /left/i.test(l))).toBe(true)
  })
})
