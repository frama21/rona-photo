/** AI Enhance runs for minutes: what the user does meanwhile must survive it. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule, mocked } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { waitUntil } from "@/test/wait"
import { makeImageRecord } from "../../../../test/factories"

const assets = new Map<string, Blob>()
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    writeAsset: async (p: string, kind: string, name: string, blob: Blob, size = "") =>
      void assets.set(`${p}/${kind}/${size}/${name}`, blob),
    readAsset: async (p: string, kind: string, name: string, size = "") =>
      assets.get(`${p}/${kind}/${size}/${name}`) ?? null,
    deleteAsset: async (p: string, kind: string, name: string, size = "") =>
      void assets.delete(`${p}/${kind}/${size}/${name}`),
    deleteOriginal: async (p: string, name: string) => void assets.delete(`${p}/originals//${name}`),
    deleteThumbGeneration: async () => undefined
  }
}))
/** The model: each run waits until the test finishes it. */
const runs = [] as Array<() => void>
await mockModule("@/core/ai/services/ai-image-ops.service", () => {
  const model = () =>
    new Promise(resolve =>
      runs.push(() =>
        resolve({
          width: 2,
          height: 2,
          getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(16) }) })
        })
      )
    )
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
  generateThumbnails: async () => ["sm", "md", "lg", "preview"].map(name => ({ name, blob: new Blob([name]) }))
}))
const bitmap = { close: vi.fn() } as unknown as ImageBitmap
const loadEditBitmap = vi.fn<(image: unknown) => Promise<ImageBitmap | null>>(async () => bitmap)
await mockModule("@/shared/services/catalog", () => ({
  loadEditBitmap: (image: unknown) => loadEditBitmap(image),
  evictEditBitmap: vi.fn()
}))

import { useAppStore } from "@/app/stores"
import { closeBitmap } from "@/core/render/services"
import { enhanceImages } from "@/shared/services/enhance/services"

const cat = () => useAppStore.getState().catalog
const photo = () => cat().images.find(i => i.id === "a")!
const denoise = { type: "denoise" as const, strength: 50 }
const modelRuns = (n: number) => waitUntil(() => expect(runs).toHaveLength(n))
const mask = { id: "m", kind: "linear", name: "Sky" } as never

function open(id: string, photoId = "a") {
  cat().setProject({
    id,
    name: id,
    mode: "opfs",
    settings: { mode: "opfs", previewResolution: 1920, writeSidecars: false },
    createdAt: "",
    images: [makeImageRecord(photoId, { isRaw: true, fileName: `${photoId}.CR2` })],
    collections: [],
    smartCollections: [],
    presets: [],
    exportPresets: []
  } as never)
}

beforeEach(() => {
  runs.length = 0
  assets.clear()
  loadEditBitmap.mockReset().mockResolvedValue(bitmap)
  mocked(bitmap.close).mockClear()
  stubGlobal("createImageBitmap", async () => ({ close: vi.fn() }))
  useAppStore.setState(useAppStore.getInitialState(), true)
  open("p1")
})

describe("a photo that cannot be enhanced", () => {
  it("counts a source that fails to load as failed and leaves the catalog as it was", async () => {
    loadEditBitmap.mockRejectedValue(new Error("decode crashed"))
    expect(await enhanceImages([photo()], denoise, "duplicate")).toEqual({
      succeeded: [],
      failed: 1,
      modelMissing: false,
      cancelled: false
    })
    expect(runs).toHaveLength(0) // the model never ran
    expect(cat().images.map(i => i.id)).toEqual(["a"])
    expect([...assets.keys()]).toEqual([])
  })
})

describe("7: what happens while AI Enhance runs", () => {
  it.each(["duplicate", "replace"] as const)("a result (%s) never reaches another project", async mode => {
    const run = enhanceImages([photo()], denoise, mode)
    await modelRuns(1)
    open("p2", "z")
    runs[0]()
    expect(await run).toMatchObject({ succeeded: [], cancelled: true })
    expect(cat().images.map(i => i.id)).toEqual(["z"])
    expect([...assets.keys()]).toEqual([])
  })

  it("a switch while the result is being written leaves no files behind", async () => {
    const { storage } = await import("@/core/storage/services/storage.service")
    const write = storage.writeAsset
    vi.spyOn(storage, "writeAsset").mockImplementation(async (...a) => {
      await write(...a)
      if (cat().projectId === "p1") open("p2", "z")
    })
    const run = enhanceImages([photo()], denoise, "duplicate")
    await modelRuns(1)
    runs[0]()
    expect((await run).cancelled).toBe(true)
    expect(cat().images.map(i => i.id)).toEqual(["z"])
    expect([...assets.keys()]).toEqual([])
    mocked(storage.writeAsset).mockRestore()
  })

  it.each(["duplicate", "replace"] as const)("edits made meanwhile are kept (%s)", async mode => {
    const run = enhanceImages([photo()], denoise, mode)
    await modelRuns(1)
    useAppStore.setState(s => {
      s.catalog.images[0].editSettings.exposure = 1.5
      s.catalog.images[0].masks = [mask]
      s.catalog.images[0].rating = 4
    })
    runs[0]()
    const { succeeded } = await run
    const result = cat().images.find(i => i.id === succeeded[0])!
    expect(result.editSettings.exposure).toBe(1.5)
    expect(result.rating).toBe(4)
    expect(result.enhanced?.type).toBe("denoise")
    expect(photo().masks).toEqual([mask])
  })

  it("enhancing an enhanced photo never touches the file it lives in until the new one is in place", async () => {
    const dng = "p1/originals//a.dng"
    const thumb = "p1/thumbnails/md/a.jpg"
    assets.set(dng, new Blob(["first"]))
    assets.set(thumb, new Blob(["first look"]))
    useAppStore.setState(s => {
      s.catalog.images[0].relativePath = "a.dng"
      s.catalog.images[0].enhanced = { type: "denoise", strength: 50, sourceId: "a", at: "" }
    })
    const run = enhanceImages([photo()], { type: "superres", scale: 2 }, "replace")
    await modelRuns(1)
    useAppStore.setState(s => void (s.catalog.projectId = "p2"))
    runs[0]()
    await run
    expect(await assets.get(dng)?.text()).toBe("first")

    useAppStore.setState(s => void (s.catalog.projectId = "p1"))
    const { storage } = await import("@/core/storage/services/storage.service")
    const write = storage.writeAsset
    vi.spyOn(storage, "writeAsset").mockImplementation(async (...a) => {
      await write(...a)
      if (a[4] === "md") useAppStore.setState(s => void (s.catalog.projectId = "p2")) // left half-way
    })
    const again = enhanceImages([photo()], { type: "superres", scale: 2 }, "replace")
    await modelRuns(2)
    runs[1]()
    await again
    mocked(storage.writeAsset).mockRestore()
    expect(await assets.get(dng)?.text()).toBe("first")
    expect(await assets.get(thumb)?.text()).toBe("first look")
    expect([...assets.keys()].sort()).toEqual([dng, thumb])
  })

  it("a photo removed meanwhile does not come back", async () => {
    const run = enhanceImages([photo()], denoise, "replace")
    await modelRuns(1)
    useAppStore.setState(s => void (s.catalog.images = []))
    runs[0]()
    expect(await run).toMatchObject({ succeeded: [], failed: 1 })
    expect([...assets.keys()]).toEqual([])
  })

  it("runs one photo at a time, also across two starts", async () => {
    const first = enhanceImages([photo()], denoise, "replace")
    const second = enhanceImages([photo()], { type: "superres", scale: 2 }, "replace")
    await modelRuns(1)
    await new Promise(r => setTimeout(r, 10))
    expect(runs).toHaveLength(1)
    runs[0]()
    await first
    await modelRuns(2)
    runs[1]()
    await second
    expect(photo().enhanced?.type).toBe("superres")
  })

  it("14: the source stays open until the model is done with it", async () => {
    const run = enhanceImages([photo()], denoise, "duplicate")
    await modelRuns(1)
    closeBitmap(bitmap)
    expect(bitmap.close).not.toHaveBeenCalled()
    runs[0]()
    await run
    expect(bitmap.close).toHaveBeenCalledTimes(1)
  })
})
