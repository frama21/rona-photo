/** A folder over the catalog limit is cut with one info toast, never silently (E3-3). */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetModules } from "@/test/modules"

const writeAsset = vi.fn(async () => undefined)
const deleteAssetsFor = vi.fn(async () => undefined)
await mockModule("@/core/storage/services/storage.service", () => ({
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
await mockModule("@/core/codecs/decode/services/decode-image.service", () => ({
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
await mockModule("@/core/codecs/decode/helpers/thumbnail-generator.helpers", () => ({
  generateThumbnails: async () => [{ name: "sm", blob: new Blob(["x"]), width: 1, height: 1 }]
}))
/** Hashes handed out in order (one per imported photo); empty = every photo gets the all-zero hash. */
const hashes = { queue: [] as string[] }
await mockModule("@/core/codecs/decode/helpers/phash.helpers", () => ({
  computePHash: () => hashes.queue.shift() ?? "0000000000000000"
}))
await mockModule("@/core/codecs/exif/helpers/extract-exif.helpers", () => ({ extractExif: async () => ({}) }))
const concurrency = { value: 2 }
await mockModule("@/shared/services/catalog/helpers/import-profile.helpers", () => ({
  importProfile: () => ({ concurrency: concurrency.value })
}))
const warm = vi.fn()
await mockModule("@/shared/services/processing/services/warmup.service", () => ({
  warmLinearCaches: (...a: unknown[]) => warm(...a)
}))
await mockModule("@/shared/services/catalog/services/project.service", () => ({
  refreshRecentCount: async () => undefined
}))

const toast = vi.fn()
await mockModule("@/shared/components/ui", async importOriginal => ({
  ...importOriginal,
  toast
}))

afterEach(() => {
  delete process.env.VITE_MAX_CATALOG_SIZE
})

beforeEach(() => {
  vi.clearAllMocks()
  process.env.VITE_MAX_CATALOG_SIZE = "2"
  resetModules()
})

describe("importFiles limit", () => {
  it("tells how many files were left out when the catalog limit cuts the queue", async () => {
    // Modules were reset for the env stub: load the interface language again.
    const { registerCatalogues, setLocale } = await import("@/shared/i18n")
    registerCatalogues((await import("@/app/i18n")).i18nSetup)
    await setLocale("en")
    const { useAppStore } = await import("@/app/stores")
    const { importFiles } = await import("@/shared/services/catalog/services/import-images.service")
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
    const files = ["a", "b", "c", "d", "e"].map(n => ({
      relativePath: n + ".jpg",
      file: new File(["x" + n], n + ".jpg", { type: "image/jpeg" })
    }))
    await importFiles(files)
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "info", title: expect.stringContaining("limit 2") })
    )
    expect(toast.mock.calls[0][0].title).toContain("3 files were not imported")
  })
})
