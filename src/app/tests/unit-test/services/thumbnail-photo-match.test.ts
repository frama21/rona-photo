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
const warmEditSource = vi.hoisted(() => vi.fn(async () => true))
vi.mock("@/shared/services/processing/services/preview-loader.service", () => ({ warmEditSource }))
vi.mock("@/shared/services/catalog/helpers/import-profile.helpers", () => ({
  importProfile: () => ({ concurrency: 2 })
}))
const renderer = { isAvailable: true, snapshot: async () => ({ close: vi.fn() }), hasMaskBitmap: () => false }
vi.mock("@/core/render/services/renderer-lease.service", () => ({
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
vi.mock("@/core/codecs/decode/helpers/thumbnail-generator.helpers", () => ({
  generateThumbnails: async () => [{ name: "sm", blob: new Blob(["t"]) }]
}))
const MATCH = { curve: { contrast: 1.2, pivot: 0.6, white: 1.2 }, saturation: 1, sectors: [] }
const storePhotoLook = vi.fn(async (image: { id: string }) => {
  const rec = state.catalog.images.find(i => (i as { id: string }).id === image.id) as Record<string, never>
  Object.assign(rec, { photoMatchVersion: 1 })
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
    expect(warmEditSource).not.toHaveBeenCalled() // ADR-0033: an unedited RAW is never decoded for a thumbnail
  })

  it("keeps an edited RAW's thumbnail when its linear source was dropped by the cache limit (no 8-bit render), and decodes it again", async () => {
    linear.value = null
    state.catalog.images = [{ ...(await raw()), photoMatchVersion: 1, processed: true }]
    const { renderThumbnailNow } = await load()
    expect(await renderThumbnailNow(state.catalog.images[0] as never)).toBe(false)
    expect(rendered).toHaveLength(0)
    expect(warmEditSource).toHaveBeenCalledTimes(1)
  })

  /**
   * An unmatched PV2 RAW whose settings differ from the import (so its signature is not the source's) and no linear cache.
   * @param processed - Whether the photo was edited.
   * @returns The record.
   */
  async function queued(processed: boolean) {
    const image = await raw()
    ;(image.editSettings as { exposure: number }).exposure = 0.7
    image.processed = processed
    const { renderSignature, SOURCE_SIG } = await import("@/shared/entities/image-record")
    expect(renderSignature(image as never)).not.toBe(SOURCE_SIG)
    linear.value = null
    state.catalog.images = [image]
    return image
  }

  it("an unedited unmatched RAW with a mounted cell is skipped: no decode, no failure, no retry", async () => {
    vi.useFakeTimers()
    try {
      const image = await queued(false)
      const { requestThumbnail } = await load()
      requestThumbnail(image as never)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(warmEditSource).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0) // no backoff timer was armed
      requestThumbnail(image as never) // not queued again until invalidateThumbnail
      await vi.advanceTimersByTimeAsync(1000)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it("an edited RAW whose linear source was evicted is decoded once, at background priority (warmEditSource)", async () => {
    vi.useFakeTimers()
    try {
      const image = await queued(true)
      const { requestThumbnail } = await load()
      requestThumbnail(image as never, true)
      await vi.advanceTimersByTimeAsync(100)
      expect(warmEditSource).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("calls a thumbnail rendered before the match stale, though its signature is the record's", async () => {
    const image = await raw()
    state.catalog.images = [image]
    const { renderSignature } = await import("@/shared/entities/image-record")
    state.catalog.thumbSigs = { a: renderSignature(image as never) }
    const { isThumbnailCurrent } = await load()
    expect(isThumbnailCurrent(image as never)).toBe(false)
    image.photoMatchVersion = 1
    expect(isThumbnailCurrent({ ...image } as never)).toBe(true)
  })
})
