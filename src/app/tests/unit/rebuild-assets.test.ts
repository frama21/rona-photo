/** A project opened from a moved folder has photos and edits but no thumbnails here (ADR-0027): they are rebuilt. */
import { describe, it, expect, vi, beforeEach } from "vitest"

const files = new Map<string, Blob>()
const key = (kind: string, size: string | undefined, name: string) => `${kind}/${size ?? ""}/${name}`
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: async (_p: string, kind: string, name: string, size?: string) =>
      files.get(key(kind, size, name)) ?? null,
    writeAsset: async (_p: string, kind: string, name: string, blob: Blob, size?: string) => {
      files.set(key(kind, size, name), blob)
    }
  }
}))
const decode = vi.fn(async (..._a: unknown[]) => ({ bitmap: { close: vi.fn(), width: 8, height: 8 } }))
vi.mock("@/core/codecs/decode/services/decode-image.service", () => ({
  decodeImageFile: (...a: unknown[]) => decode(...a)
}))
vi.mock("@/core/codecs/decode/helpers/thumbnail-generator.helper", () => ({
  generateThumbnails: async () => [
    { name: "sm", blob: new Blob(["s"]), width: 1, height: 1 },
    { name: "md", blob: new Blob(["m"]), width: 1, height: 1 },
    { name: "lg", blob: new Blob(["l"]), width: 1, height: 1 },
    { name: "preview", blob: new Blob(["p"]), width: 1, height: 1 }
  ]
}))
const getOriginalBlob = vi.fn(async (..._a: unknown[]) => new Blob(["orig"]) as Blob | null)
vi.mock("@/shared/services/catalog/services/project.service", () => ({
  getOriginalBlob: (...a: unknown[]) => getOriginalBlob(...a)
}))
const warm = vi.fn()
vi.mock("@/shared/services/processing/services/warmup.service", () => ({
  warmLinearCaches: (...a: unknown[]) => warm(...a)
}))
const profile = vi.hoisted(() => ({ warmUp: true }))
vi.mock("@/shared/services/catalog/helpers/import-profile.helper", () => ({
  importProfile: () => ({ concurrency: 2, warmUp: profile.warmUp })
}))

import { useAppStore } from "@/app/stores"
import { rebuildMissingAssets } from "@/shared/services/catalog/services/rebuild-assets.service"

const img = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  fileName: `${id}.CR2`,
  mimeType: "",
  isRaw: true,
  missing: false,
  unsupported: false,
  editSettings: {},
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

beforeEach(() => {
  files.clear()
  vi.clearAllMocks()
  profile.warmUp = true
})

describe("rebuildMissingAssets", () => {
  it("makes the thumbnails and preview a moved project lacks, and resets the recorded generation to the unedited one", async () => {
    open([img("a"), img("b")], { a: "abc123", b: "def456" }) // recorded generations that do not exist here
    expect(await rebuildMissingAssets()).toBe(2)
    for (const id of ["a", "b"]) {
      for (const size of ["sm", "md", "lg"]) expect(files.has(key("thumbnails", size, `${id}.jpg`))).toBe(true)
      expect(files.has(key("previews", "preview", `${id}.jpg`))).toBe(true)
    }
    expect(useAppStore.getState().catalog.thumbSigs).toEqual({ a: "0", b: "0" }) // lazy regeneration paints the edits
    // The job carries on into its last step (preparing the RAWs, mocked here); nothing is left in the rebuild step.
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

  it("warms the RAWs afterwards, the edited ones first: their thumbnail shows the unedited camera JPEG until then", async () => {
    open([
      img("plain1"),
      img("edited", { processed: true }),
      img("jpg", { isRaw: false, processed: true }),
      img("plain2")
    ])
    await rebuildMissingAssets()
    expect(warm).toHaveBeenCalledWith(["edited", "plain1", "plain2"], expect.any(String))
  })

  it("on a constrained device still warms the edited RAWs (they would never show their edits otherwise), and only those", async () => {
    profile.warmUp = false
    open([img("plain"), img("edited", { processed: true })])
    await rebuildMissingAssets()
    expect(warm).toHaveBeenCalledWith(["edited"], expect.any(String))
    warm.mockClear()
    open([img("plain")])
    await rebuildMissingAssets()
    expect(warm).not.toHaveBeenCalled()
  })

  it("a project with everything in place only warms and reports nothing rebuilt", async () => {
    open([img("a")])
    files.set(key("thumbnails", "md", "a.jpg"), new Blob(["x"]))
    expect(await rebuildMissingAssets()).toBe(0)
    expect(warm).toHaveBeenCalledWith(["a"], expect.any(String))
  })
})
