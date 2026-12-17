/** AI Enhance alone: pixels in, a new record or a patch out, only for an owner that is still there (ADR-0058). */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import type { ImageRecord } from "../../../../entities/image-record/types/image-record.types"
import type { EnhanceJob, EnhanceOwner, EnhanceResult } from "../../../types/enhance.types"
import { enhancePhoto, runEnhanceBatch } from "../../../services/enhance.service"
import { EnhancementCancelledError } from "../../../services/ai-image-ops.service"
import { makeImageRecord } from "../../../../../test/factories"

const assets = new Map<string, Blob>()
const retired = [] as string[]
/** What the model run throws, when a test sets it. */
const broken = { with: null as unknown }
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    writeAsset: async (_p: string, kind: string, name: string, blob: Blob) =>
      void assets.set(`${kind}/${name}`, blob),
    readAsset: async () => null,
    deleteThumbGeneration: async (_p: string, name: string) => void retired.push(name)
  }
}))
await mockModule("@/core/ai/services/ai-image-ops.service", () => {
  const model = async () => {
    if (broken.with) throw broken.with
    return {
      width: 4,
      height: 2,
      getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(32) }) })
    }
  }
  return {
    applyAINoiseReduction: model,
    applyAISuperResolution: model,
    EnhancementCancelledError: class extends Error {},
    ModelMissingError: class extends Error {}
  }
})
await mockModule("@/core/codecs/encode/helpers", () => ({ encodeDngBestEffort: () => new Blob(["dng"]) }))
await mockModule("@/core/codecs/decode/helpers", () => ({
  computePHash: () => "f".repeat(16),
  generateThumbnails: async () => [{ name: "preview", blob: new Blob(["preview"]) }]
}))

const photo = makeImageRecord("a", { isRaw: true, fileName: "a.CR2" })
const job = (mode: "duplicate" | "replace"): EnhanceJob => ({
  projectId: "p1",
  image: photo,
  source: {} as ImageBitmap,
  option: { type: "denoise", strength: 40 },
  mode,
  sizes: [{ name: "preview", maxDimension: 1920 }],
  stamp: { id: "new", at: "2026-01-01T00:00:00.000Z" }
})
function owner(current: () => ImageRecord | undefined) {
  const added: ImageRecord[] = []
  const patches: Partial<ImageRecord>[] = []
  const o: EnhanceOwner = {
    current,
    add: record => void added.push(record),
    replace: patch => (patches.push(patch), "a-old")
  }
  return { ...o, added, patches }
}

beforeEach(() => {
  assets.clear()
  retired.length = 0
  broken.with = null
  stubGlobal("createImageBitmap", async () => ({ close: vi.fn() }))
})

describe("enhancePhoto", () => {
  it("adds a new photo with the identity it was given", async () => {
    const o = owner(() => photo)
    expect(await enhancePhoto(job("duplicate"), o)).toEqual({ ok: true, imageId: "new" })
    expect(o.added[0]).toMatchObject({
      id: "new",
      fileName: "a (Enhanced).dng",
      dimensions: { width: 4, height: 2 },
      enhanced: { type: "denoise", strength: 40, sourceId: "a" }
    })
    expect([...assets.keys()]).toEqual(["originals/new.dng", "previews/new-demosaic.jpg"])
  })

  it("replaces in a new file and retires the old thumbnail", async () => {
    const o = owner(() => photo)
    expect(await enhancePhoto(job("replace"), o)).toEqual({ ok: true, imageId: "a" })
    expect(o.patches[0]).toMatchObject({ relativePath: "a.dng", history: [], masks: [] })
    expect(retired).toEqual([expect.stringContaining("a-old")])
  })

  it("writes nothing when the photo is gone", async () => {
    const o = owner(() => undefined)
    expect(await enhancePhoto(job("replace"), o)).toEqual({ ok: false, error: "gone" })
    expect(o.patches).toEqual([])
    expect([...assets.keys()]).toEqual([])
  })
})

describe("enhancePhoto when the model run fails", () => {
  it.each([
    [new EnhancementCancelledError(), { ok: false, error: "cancelled" }],
    [new Error("out of memory"), { ok: false, error: "failed", message: "out of memory" }]
  ])("answers %s and leaves the photo and its files alone", async (error, expected) => {
    broken.with = error
    const o = owner(() => photo)
    expect<unknown>(await enhancePhoto(job("replace"), o)).toEqual(expected)
    expect([o.patches, o.added, assets.size]).toEqual([[], [], 0])
  })
})

describe("runEnhanceBatch", () => {
  const photos = [photo, makeImageRecord("b"), makeImageRecord("c")]
  const answers = (results: EnhanceResult[]) => async () => results.shift()!

  it("counts failures and stops at a missing model", async () => {
    const result = await runEnhanceBatch(
      photos,
      answers([
        { ok: false, error: "failed" },
        { ok: false, error: "model-missing", modelName: "denoise" }
      ])
    )
    expect(result).toMatchObject({ succeeded: [], failed: 1, modelMissing: true, modelName: "denoise" })
  })

  it("starts nothing once cancelled", async () => {
    const controller = new AbortController()
    const one = vi.fn(async () => (controller.abort(), { ok: true, imageId: "a" }))
    const result = await runEnhanceBatch(photos, one, { signal: controller.signal })
    expect(one).toHaveBeenCalledTimes(1)
    expect(result).toMatchObject({ succeeded: ["a"], cancelled: true })
  })

  it("skips a photo whose turn comes after the run was cancelled", async () => {
    const controller = new AbortController()
    const one = vi.fn(async (id: string) => ({ ok: true, imageId: id }))
    // Cancelling from the progress callback lands between the loop's check and the photo's turn.
    const result = await runEnhanceBatch(photos, one, {
      signal: controller.signal,
      onProgress: () => controller.abort()
    })
    expect(one).not.toHaveBeenCalled()
    expect(result).toMatchObject({ succeeded: [], failed: 0, cancelled: true, modelMissing: false })
  })

  it("turns each photo's progress into one fraction over the batch", async () => {
    const seen: Array<[number, string]> = []
    await runEnhanceBatch(
      photos.slice(0, 2),
      async (id, run) => {
        run.onProgress?.(0.5)
        return { ok: true, imageId: id }
      },
      { onProgress: (fraction, name) => seen.push([fraction, name]) }
    )
    expect(seen).toEqual([
      [0, "a.CR2"],
      [0.25, "a.CR2"],
      [0.5, photos[1].fileName],
      [0.75, photos[1].fileName],
      [1, ""]
    ])
  })
})
