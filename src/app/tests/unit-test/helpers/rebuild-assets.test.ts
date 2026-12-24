/** A project opened from a moved folder has photos and edits but no thumbnails here (ADR-0027): they are rebuilt. */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { t } from "@/shared/i18n"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"

const files = new Map<string, Blob>()
const key = (kind: string, size: string | undefined, name: string) => `${kind}/${size ?? ""}/${name}`
await mockModule("@/shared/services/processing/services/thumbnail-freshness.service", () => ({
  requestStaleThumbnails: vi.fn(),
  startThumbnailFreshness: vi.fn()
}))
/** The thumbnail files the mounted cells watch, in mount order. */
let watched: string[] = []
/** Called by every lookup, so a test can hold it back. */
const lookup = vi.fn(async () => undefined)
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    watchedAssets: (_p: string, kind: string) => (kind === "thumbnails" ? watched : []),
    readAsset: async (_p: string, kind: string, name: string, size?: string) => {
      await lookup()
      return files.get(key(kind, size, name)) ?? null
    },
    writeAsset: async (_p: string, kind: string, name: string, blob: Blob, size?: string) => {
      files.set(key(kind, size, name), blob)
    }
  }
}))
const decode = vi.fn(async (..._a: unknown[]) => ({ bitmap: { close: vi.fn(), width: 8, height: 8 } }))
await mockModule("@/core/codecs/decode/services/decode-image.service", () => ({
  decodeImageFile: (...a: unknown[]) => decode(...a)
}))
await mockModule("@/core/codecs/decode/helpers/thumbnail-generator.helpers", () => ({
  generateThumbnails: async () => [
    { name: "sm", blob: new Blob(["s"]), width: 1, height: 1 },
    { name: "md", blob: new Blob(["m"]), width: 1, height: 1 },
    { name: "lg", blob: new Blob(["l"]), width: 1, height: 1 },
    { name: "preview", blob: new Blob(["p"]), width: 1, height: 1 }
  ]
}))
const getOriginalBlob = vi.fn(async (..._a: unknown[]) => new Blob(["orig"]) as Blob | null)
await mockModule("@/shared/services/catalog/services/project.service", () => ({
  getOriginalBlob: (...a: unknown[]) => getOriginalBlob(...a),
  onProjectSwitch: () => undefined
}))
const warm = vi.fn()
await mockModule("@/shared/services/processing/services/warmup.service", () => ({
  warmLinearCaches: (...a: unknown[]) => warm(...a)
}))
await mockModule("@/shared/services/catalog/helpers/import-profile.helpers", () => ({
  importProfile: () => ({ concurrency: 2 })
}))
const trim = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/shared/services/processing/services/linear-cache.service", () => ({
  trimLinearCache: (...a: unknown[]) => trim(...a)
}))

import { useAppStore } from "@/app/stores"
import { rebuildMissingAssets } from "@/shared/services/catalog"
import { requestOperationCancel } from "@/shared/services/operation-cancel.service"

const img = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  fileName: `${id}.CR2`,
  mimeType: "",
  isRaw: true,
  missing: false,
  unsupported: false,
  editSettings: createDefaultEditSettings(),
  masks: [],
  ...over
})

function open(images: Array<Record<string, unknown>>, thumbSigs: Record<string, string> = {}) {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useAppStore.getState().catalog.setProject({
    id: "p",
    name: "P",
    mode: "directory",
    settings: { mode: "directory", previewResolution: 1920, writeSidecars: false },
    createdAt: "",
    images: images as never,
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: [],
    thumbSigs
  } as never)
}

/** The photos whose original was asked for, in order. */
const asked = () => getOriginalBlob.mock.calls.map(([image]) => (image as { id: string }).id)

beforeEach(() => {
  files.clear()
  watched = []
  vi.clearAllMocks()
  lookup.mockImplementation(async () => undefined)
  getOriginalBlob.mockImplementation(async () => new Blob(["orig"]))
  decode.mockImplementation(async () => ({ bitmap: { close: vi.fn(), width: 8, height: 8 } }))
})

describe("rebuildMissingAssets", () => {
  it("makes the thumbnails and preview a moved project lacks, and resets the recorded generation to the unedited one", async () => {
    open([img("a"), img("b", { processed: true })], { a: "abc123", b: "def456" }) // generations that are not here
    expect(await rebuildMissingAssets()).toBe(2)
    for (const id of ["a", "b"]) {
      for (const size of ["sm", "md", "lg"]) expect(files.has(key("thumbnails", size, `${id}.jpg`))).toBe(true)
      expect(files.has(key("previews", "preview", `${id}.jpg`))).toBe(true)
    }
    expect(useAppStore.getState().catalog.thumbSigs).toEqual({ a: "0", b: "0" }) // lazy regeneration paints the edits
    // The job carries on into its last step (preparing the edited RAW, mocked here); nothing is left in the rebuild step.
    const job = useAppStore.getState().status.operations.find(o => o.state === "running")
    expect(job).toMatchObject({ stepIndex: 1 })
  })

  it("leaves photos that already have their thumbnail alone (a same-device reopen costs only lookups)", async () => {
    open([img("a")], { a: "abc123" })
    files.set(key("thumbnails", "md", "a.abc123.jpg"), new Blob(["x"]))
    expect(await rebuildMissingAssets()).toBe(0)
    expect(decode).not.toHaveBeenCalled()
  })

  it("points a photo at its unedited thumbnail when only that one exists, without decoding anything", async () => {
    open([img("a")], { a: "abc123" })
    files.set(key("thumbnails", "md", "a.jpg"), new Blob(["x"]))
    expect(await rebuildMissingAssets()).toBe(0)
    expect(useAppStore.getState().catalog.thumbSigs.a).toBe("0")
    expect(decode).not.toHaveBeenCalled()
  })

  it("skips photos gone from disk, unsupported and enhanced ones, and survives an unreachable or undecodable original", async () => {
    open([
      img("gone", { missing: true }),
      img("bad", { unsupported: true }),
      img("enh", { enhanced: {} }),
      img("lost"),
      img("broken")
    ])
    getOriginalBlob.mockImplementation(async (image: unknown) =>
      (image as { id: string }).id === "lost" ? null : new Blob(["o"])
    )
    decode.mockImplementation(async (file: unknown) => {
      if ((file as File).name.startsWith("broken")) throw new Error("cannot decode")
      return { bitmap: { close: vi.fn(), width: 1, height: 1 } }
    })
    expect(await rebuildMissingAssets()).toBe(0)
    expect(decode).toHaveBeenCalledTimes(1) // only "broken" reached the decoder
    expect(files.size).toBe(0)
  })

  it("warms only the edited RAWs, on every device: an unedited RAW keeps its camera JPEG until opened (ADR-0033)", async () => {
    open([
      img("plain1"),
      img("edited", { processed: true }),
      img("jpg", { isRaw: false, processed: true }),
      img("plain2")
    ])
    await rebuildMissingAssets()
    expect(warm).toHaveBeenCalledWith(["edited"], expect.any(String))
  })

  it("1: stops when another project is opened: no original, thumbnail or signature crosses over", async () => {
    open([img("a"), img("b"), img("c"), img("d")])
    getOriginalBlob.mockImplementation(async () => {
      useAppStore.setState(s => {
        s.catalog.projectId = "other"
        s.catalog.thumbSigs = {}
      })
      return new Blob(["o"])
    })
    await rebuildMissingAssets()
    expect(getOriginalBlob).toHaveBeenCalledTimes(1)
    expect(files.size).toBe(0)
    expect(useAppStore.getState().catalog.thumbSigs).toEqual({})
  })

  it("a project with everything in place starts nothing, and trims the linear cache to its limit", async () => {
    open([img("a")])
    files.set(key("thumbnails", "md", "a.jpg"), new Blob(["x"]))
    expect(await rebuildMissingAssets()).toBe(0)
    expect(warm).not.toHaveBeenCalled()
    expect(trim).toHaveBeenCalledWith("p")
  })

  it("prepares an edited RAW whose thumbnail is behind as a job of its own when nothing needs rebuilding", async () => {
    open([img("a", { processed: true })])
    files.set(key("thumbnails", "md", "a.jpg"), new Blob(["x"]))
    expect(await rebuildMissingAssets()).toBe(0)
    const job = useAppStore.getState().status.operations.find(o => o.id.startsWith("prepare-"))
    expect(job).toMatchObject({ state: "running", stepIndex: 0 })
    expect<unknown>(job?.steps).toEqual([t("import.import-dialog.step-prepare")])
    expect(warm).toHaveBeenCalledWith(["a"], job!.id)
    expect(useAppStore.getState().status.operations.some(o => o.id.startsWith("rebuild-"))).toBe(false)
  })

  it("makes the photos on screen first, whatever generation their cell asked for, then the rest in catalog order", async () => {
    open([img("a"), img("b"), img("c"), img("d"), img("e")], { e: "abc123" })
    watched = ["elsewhere.jpg", "e.abc123.jpg", "c.jpg"]
    expect(await rebuildMissingAssets()).toBe(5)
    expect(asked()).toEqual(["e", "c", "a", "b", "d"])
  })

  it("follows the screen: photos scrolled into view halfway are next", async () => {
    open([img("a"), img("b"), img("c"), img("d"), img("e"), img("f")])
    getOriginalBlob.mockImplementation(async image => {
      if ((image as { id: string }).id === "b") watched = ["f.jpg", "e.jpg"]
      return new Blob(["orig"])
    })
    expect(await rebuildMissingAssets()).toBe(6)
    expect(asked()).toEqual(["a", "b", "f", "e", "c", "d"])
  })

  it("reports every photo, and a cancel keeps what is done and starts no other", async () => {
    open([img("a"), img("b"), img("c"), img("d"), img("e")])
    const reported = new Map<string, number>()
    const stop = useAppStore.subscribe(s => {
      const job = s.status.operations.find(o => o.id.startsWith("rebuild-"))
      if (job) reported.set(job.label, job.progress)
    })
    getOriginalBlob.mockImplementation(async image => {
      if ((image as { id: string }).id === "c") {
        const job = useAppStore.getState().status.operations.find(o => o.id.startsWith("rebuild-"))
        requestOperationCancel(job!.id)
      }
      return new Blob(["orig"])
    })
    const rebuilt = await rebuildMissingAssets()
    stop()
    expect(asked().slice(0, 3)).toEqual(["a", "b", "c"])
    expect(asked().length).toBeLessThan(5)
    expect(rebuilt).toBe(asked().length)
    expect(files.has(key("thumbnails", "md", "a.jpg"))).toBe(true)
    expect(reported.get(t("import.import-dialog.rebuilding-progress", { done: 1, total: 5 }))).toBe(20)
  })

  it("looks thumbnails up side by side and keeps the catalog order", async () => {
    const ids = Array.from({ length: 70 }, (_, i) => `p${i}`)
    open(ids.map(id => img(id)))
    let running = 0
    let most = 0
    lookup.mockImplementation(async () => {
      most = Math.max(most, ++running)
      await new Promise(resolve => setTimeout(resolve, 1))
      running--
    })
    expect(await rebuildMissingAssets()).toBe(70)
    expect(most).toBeGreaterThan(8)
    expect(most).toBeLessThanOrEqual(32)
    expect(asked()).toEqual(ids)
  })

  it("an error stops the other worker after the photo it is on", async () => {
    open(["a", "b", "c", "d", "e", "f"].map(id => img(id)))
    getOriginalBlob.mockImplementation(async image => {
      if ((image as { id: string }).id === "a") throw new Error("storage went away")
      return new Blob(["orig"])
    })
    await expect(rebuildMissingAssets()).rejects.toThrow("storage went away")
    await new Promise(resolve => setTimeout(resolve, 20)) // the other worker ends its photo
    expect(asked()).toEqual(["a", "b"])
    expect(useAppStore.getState().status.operations.some(o => o.state === "running")).toBe(false)
  })

  it("ends the job and passes the error on when something unexpected stops the rebuild", async () => {
    open([img("a"), img("b")])
    getOriginalBlob.mockRejectedValue(new Error("storage went away"))
    await expect(rebuildMissingAssets()).rejects.toThrow("storage went away")
    const job = useAppStore.getState().status.operations.find(o => o.id.startsWith("rebuild-"))
    expect(job).toMatchObject({ state: "done" })
    expect(warm).not.toHaveBeenCalled()
  })
})
