/**
 * The background warm-up brings an edited RAW's thumbnail up to date: it fits the colour match (ADR-0032), then renders
 * the thumbnail at once, before the linear cache limit may drop the source (ADR-0033).
 */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { waitUntil } from "@/test/wait"

const state = {
  catalog: {
    projectId: "p",
    projectSettings: { previewResolution: 1920 },
    images: [] as unknown[],
    activeImageId: null as string | null
  },
  ui: { view: "library" }
}
await mockModule("@/app/stores", () => ({
  useAppStore: {
    getState: () => state,
    setState: (change: (s: typeof state) => void) => change(state)
  }
}))
const readAsset = vi.fn(async (..._a: unknown[]) => null as Blob | null)
const writeAsset = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: (...a: unknown[]) => readAsset(...a),
    writeAsset: (...a: unknown[]) => writeAsset(...a)
  }
}))
const decode = vi.fn()
await mockModule("@/core/codecs/decode/services/decode-image.service", () => ({
  decodeImageFile: (...a: unknown[]) => decode(...a)
}))
await mockModule("@/shared/services/catalog/services/project.service", () => ({
  getOriginalBlob: async () => new Blob(["raw"])
}))
const renderThumbnailNow = vi.fn(async (..._a: unknown[]) => true)
const thumbCurrent = { value: false }
const cachedLinear = { value: null as unknown }
const trim = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/shared/services/processing/services/linear-cache.service", () => ({
  loadCachedLinear: async () => cachedLinear.value,
  trimLinearCache: (...a: unknown[]) => trim(...a)
}))
const MATCH = { curve: { contrast: 1.2, pivot: 0.6, white: 1.2 }, saturation: 1.05, sectors: [] }
const matchPhotoLook = vi.fn(async (..._a: unknown[]) => ({ match: MATCH, monochrome: false }))
await mockModule("@/core/color/profiles/helpers/photo-match.helpers", () => ({
  matchPhotoLook: (...a: unknown[]) => matchPhotoLook(...a)
}))

const COLOR = { camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1], asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }
const linear = { kind: "linear", width: 4, height: 2, data: new Uint16Array(32), color: COLOR }

/**
 * A PV2 RAW record on the default profile, 4 × 2 like the decoded image.
 * @param over - Fields to change.
 * @returns The record.
 */
async function raw(over: Record<string, unknown> = {}) {
  const { createDefaultEditSettings } = await import("@/core/entities/edit-settings")
  return {
    id: "a",
    fileName: "a.CR2",
    mimeType: "",
    isRaw: true,
    processVersion: 2,
    unsupported: false,
    dimensions: { width: 4, height: 2 },
    editSettings: createDefaultEditSettings(),
    masks: [],
    history: [],
    historyIndex: -1,
    ...over
  }
}

beforeEach(() => {
  resetModules()
  vi.clearAllMocks()
  state.ui.view = "library"
  state.catalog.activeImageId = null
  state.catalog.projectId = "p"
  thumbCurrent.value = false
  cachedLinear.value = null
  // The import-time camera preview exists; no linear cache yet.
  readAsset.mockImplementation(async (...a: unknown[]) => (a[2] === "a.jpg" ? new Blob(["jpeg"]) : null))
  decode.mockResolvedValue({ bitmap: { width: 4, height: 2, close: vi.fn() }, linear })
  stubGlobal("createImageBitmap", async () => ({ width: 4, height: 2, close: vi.fn() }))
  stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => ({ drawImage: vi.fn() })
      convertToBlob = async () => new Blob(["jpg"])
    }
  )
})

const load = async () => {
  const { setThumbnailPort } = await import("@/shared/services/processing/services/thumbnail-port.service")
  setThumbnailPort({
    invalidate: vi.fn(),
    isCurrent: () => thumbCurrent.value,
    renderNow: img => renderThumbnailNow(structuredClone(img))
  })
  return import("@/shared/services/processing/services/preview-loader.service")
}

describe("warmEditSource and the photo match", () => {
  it("caches the source within the limit, stores the match, then renders the thumbnail once, in the matched look", async () => {
    const image = await raw()
    state.catalog.images = [image]
    const { warmEditSource } = await load()
    expect(await warmEditSource(image as never)).toBe(true)
    expect(writeAsset).toHaveBeenCalledTimes(2) // linear cache + 8-bit preview
    expect(trim).toHaveBeenCalledWith("p", "a")
    const rec = state.catalog.images[0] as Awaited<ReturnType<typeof raw>> & { photoMatchVersion?: number }
    expect(rec.photoMatchVersion).toBe(1)
    expect(rec.editSettings.cameraProfile.match).toEqual(MATCH)
    expect(renderThumbnailNow).toHaveBeenCalledTimes(1)
    expect(renderThumbnailNow.mock.calls[0][0]).toMatchObject({
      editSettings: { cameraProfile: { match: MATCH } }
    })
  })

  it("does not fit a photo tried already, nor decode one whose linear source is cached", async () => {
    const image = await raw({ photoMatchVersion: 1 })
    state.catalog.images = [image]
    cachedLinear.value = linear
    const { warmEditSource } = await load()
    expect(await warmEditSource(image as never)).toBe(true)
    expect(decode).not.toHaveBeenCalled()
    expect(matchPhotoLook).not.toHaveBeenCalled()
    expect(renderThumbnailNow).toHaveBeenCalledTimes(1)
  })

  it("a fit that ends after a project switch is not stored on the same photo of the other project", async () => {
    const image = await raw()
    state.catalog.images = [image]
    let finish!: () => void
    matchPhotoLook.mockImplementationOnce(
      () => new Promise(res => (finish = () => res({ match: MATCH, monochrome: false })))
    )
    const { storePhotoLook } = await import("@/shared/services/processing/services/photo-match.service")
    const stored = storePhotoLook(image as never, linear as never)
    await waitUntil(() => expect(matchPhotoLook).toHaveBeenCalled())
    const copy = await raw() // a copied project keeps its photo ids
    state.catalog.projectId = "copy"
    state.catalog.images = [copy]
    finish()
    expect(await stored).toBe(false)
    expect(copy).toEqual(await raw())
  })

  it("does nothing for a photo whose thumbnail is already current", async () => {
    const image = await raw()
    state.catalog.images = [image]
    thumbCurrent.value = true
    const { warmEditSource } = await load()
    expect(await warmEditSource(image as never)).toBe(true)
    expect(decode).not.toHaveBeenCalled()
    expect(renderThumbnailNow).not.toHaveBeenCalled()
  })

  it("leaves the photo open in Develop to Develop, and fits the others meanwhile", async () => {
    const image = await raw()
    const other = await raw({ id: "b" })
    state.catalog.images = [image, other]
    state.ui.view = "develop"
    state.catalog.activeImageId = "a"
    const { warmEditSource } = await load()
    await warmEditSource(image as never)
    expect((state.catalog.images[0] as { photoMatchVersion?: number }).photoMatchVersion).toBeUndefined()
    readAsset.mockImplementation(async (...a: unknown[]) => (a[2] === "b.jpg" ? new Blob(["jpeg"]) : null))
    await warmEditSource(other as never)
    expect((state.catalog.images[1] as { photoMatchVersion?: number }).photoMatchVersion).toBe(1)
  })

  it("fits each photo once when the warm-up and a thumbnail ask at the same time", async () => {
    const image = await raw()
    state.catalog.images = [image]
    readAsset.mockImplementation(async (...a: unknown[]) => (a[2] === "a.jpg" ? new Blob(["jpeg"]) : null))
    const { storePhotoLook } = await import("@/shared/services/processing/services/photo-match.service")
    const results = await Promise.all([
      storePhotoLook(image as never, linear as never),
      storePhotoLook(image as never, linear as never)
    ])
    expect(matchPhotoLook).toHaveBeenCalledTimes(1)
    expect(results).toEqual([true, true])
  })
})
