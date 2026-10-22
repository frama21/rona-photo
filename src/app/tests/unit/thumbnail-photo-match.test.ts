/** A RAW's thumbnail is never rendered with the bundled profile before its camera match was tried (ADR-0032). */
import { describe, it, expect, vi, beforeEach } from "vitest"

const state = vi.hoisted(() => ({
  catalog: {
    projectId: "p",
    images: [] as unknown[],
    thumbSigs: {} as Record<string, string>,
    setThumbSig: vi.fn()
  },
  ui: { view: "library", gpuBackend: "auto" },
  status: { operations: [] }
}))
vi.mock("@/app/stores", () => ({ useAppStore: { getState: () => state } }))
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: async () => new Blob(["pv2"]),
    writeAsset: vi.fn(async () => undefined),
    deleteThumbGeneration: vi.fn(async () => undefined)
  }
}))
const linear = vi.hoisted(() => ({ value: null as unknown }))
vi.mock("@/shared/services/processing/services/linear-cache.service", () => ({
  loadCachedLinear: async () => linear.value
}))
const renderer = { isAvailable: true, snapshot: async () => ({ close: vi.fn() }), hasMaskBitmap: () => false }
vi.mock("@/core/render/helpers/renderer-lease.helper", () => ({
  createRendererLease: () => ({
    acquire: async () => renderer,
    peek: () => renderer,
    canvas: {},
    dispose: vi.fn()
  })
}))
const rendered: unknown[] = []
vi.mock("@/shared/services/processing/services/render-image.service", () => ({
  renderRecordToCanvas: async (_r: unknown, _c: unknown, _s: unknown, image: unknown) => {
    rendered.push(structuredClone(image))
  }
}))
vi.mock("@/core/codecs/decode/helpers/thumbnail-generator.helper", () => ({
  generateThumbnails: async () => [{ name: "sm", blob: new Blob(["t"]) }]
}))
const MATCH = { curve: { contrast: 1.2, pivot: 0.6, white: 1.2 }, saturation: 1, sectors: [] }
const storePhotoLook = vi.fn(async (image: { id: string }) => {
  const rec = state.catalog.images.find(i => (i as { id: string }).id === image.id) as Record<string, never>
  Object.assign(rec, { photoMatchTried: true })
  ;(rec.editSettings as { cameraProfile: { match?: unknown } }).cameraProfile.match = MATCH
  return true
})
vi.mock("@/shared/services/processing/services/photo-match.service", async () => {
  const real = await vi.importActual<object>("@/shared/services/processing/services/photo-match.service")
  return { ...real, storePhotoLook: (image: never) => storePhotoLook(image) }
})

/**
 * An unmatched PV2 RAW on the default profile.
 * @returns The record.
 */
async function raw() {
  const { createDefaultEditSettings } = await import("@/shared/entities/edit-settings")
  return {
    id: "a",
    isRaw: true,
    processVersion: 2,
    processed: false,
    editSettings: createDefaultEditSettings(),
    masks: []
  } as Record<string, unknown>
}

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  rendered.length = 0
  linear.value = { kind: "linear", width: 4, height: 2 }
  state.catalog.thumbSigs = {}
  vi.stubGlobal("createImageBitmap", async () => ({ width: 4, height: 2, close: vi.fn() }))
  vi.stubGlobal("OffscreenCanvas", class {})
})

const load = () => import("@/shared/services/processing/services/thumbnail.service")

describe("thumbnail of a RAW and its camera match", () => {
  it("fits the match first, then renders the thumbnail with it", async () => {
    state.catalog.images = [await raw()]
    const { renderThumbnailNow } = await load()
    expect(await renderThumbnailNow(state.catalog.images[0] as never)).toBe(true)
    expect(storePhotoLook).toHaveBeenCalledTimes(1)
    expect(rendered).toHaveLength(1)
    expect(
      (rendered[0] as { editSettings: { cameraProfile: { match: unknown } } }).editSettings.cameraProfile.match
    ).toEqual(MATCH)
  })

  it("keeps the camera JPEG while the RAW has no linear source to fit from", async () => {
    linear.value = null
    state.catalog.images = [await raw()]
    const { renderThumbnailNow } = await load()
    expect(await renderThumbnailNow(state.catalog.images[0] as never)).toBe(false)
    expect(rendered).toHaveLength(0)
  })

  it("keeps an edited RAW's thumbnail when its linear source was dropped by the cache limit (no 8-bit render)", async () => {
    linear.value = null
    state.catalog.images = [{ ...(await raw()), photoMatchTried: true, processed: true }]
    const { renderThumbnailNow } = await load()
    expect(await renderThumbnailNow(state.catalog.images[0] as never)).toBe(false)
    expect(rendered).toHaveLength(0)
  })

  it("calls a thumbnail rendered before the match stale, though its signature is the record's", async () => {
    const image = await raw()
    state.catalog.images = [image]
    const { renderSignature } = await import("@/shared/entities/image-record")
    state.catalog.thumbSigs = { a: renderSignature(image as never) }
    const { isThumbnailCurrent } = await load()
    expect(isThumbnailCurrent(image as never)).toBe(false)
    image.photoMatchTried = true
    expect(isThumbnailCurrent({ ...image } as never)).toBe(true)
  })
})
