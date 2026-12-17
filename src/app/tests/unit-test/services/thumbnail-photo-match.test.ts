/** A RAW's thumbnail is never rendered with the bundled profile before its camera match was tried (ADR-0032). */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { advanceTimers, waitUntil } from "@/test/wait"

const state = {
  catalog: {
    projectId: "p",
    images: [] as unknown[],
    thumbSigs: {} as Record<string, string>,
    setThumbSig: vi.fn()
  },
  ui: { view: "library", gpuBackend: "auto" },
  status: { operations: [] }
}
await mockModule("@/app/stores", () => ({ useAppStore: { getState: () => state } }))
const writeAsset = vi.fn(async () => undefined)
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: async () => new Blob(["pv2"]),
    writeAsset,
    deleteThumbGeneration: vi.fn(async () => undefined)
  }
}))
const linear = { value: null as unknown }
const loadCachedLinear = vi.fn(async () => linear.value)
await mockModule("@/shared/services/processing/services/linear-cache.service", () => ({ loadCachedLinear }))
const warmEditSource = vi.fn(async () => true)
await mockModule("@/shared/services/processing/services/preview-loader.service", () => ({ warmEditSource }))
await mockModule("@/shared/services/catalog/helpers/import-profile.helpers", () => ({
  importProfile: () => ({ concurrency: 2 })
}))
const renderer = { isAvailable: true, snapshot: async () => ({ close: vi.fn() }), hasMaskBitmap: () => false }
const disposeRenderer = vi.fn()
await mockModule("@/core/render/services/renderer-lease.service", () => ({
  createRendererLease: () => ({
    acquire: async () => renderer,
    peek: () => renderer,
    canvas: {},
    dispose: disposeRenderer
  })
}))
const rendered: unknown[] = []
/** What a render waits for before it ends (nothing, unless a test holds it). */
let rendering: Promise<void> = Promise.resolve()
await mockModule("@/core/render/services/record-render.service", () => ({
  renderRecordToCanvas: async (_r: unknown, _c: unknown, _s: unknown, image: unknown) => {
    rendered.push(structuredClone(image))
    await rendering
  }
}))
await mockModule("@/core/codecs/decode/helpers/thumbnail-generator.helpers", () => ({
  generateThumbnails: async () => [{ name: "sm", blob: new Blob(["t"]) }]
}))
const MATCH = { curve: { contrast: 1.2, pivot: 0.6, white: 1.2 }, saturation: 1, sectors: [] }
const storePhotoLook = vi.fn(async (image: { id: string }) => {
  const rec = state.catalog.images.find(i => (i as { id: string }).id === image.id) as Record<string, never>
  Object.assign(rec, { photoMatchVersion: 1 })
  ;(rec.editSettings as { cameraProfile: { match?: unknown } }).cameraProfile.match = MATCH
  return true
})
await mockModule("@/shared/services/processing/services/photo-match.service", () => ({
  storePhotoLook: (image: never) => storePhotoLook(image)
}))

/**
 * An unmatched PV2 RAW on the default profile.
 * @returns The record.
 */
async function raw() {
  const { createDefaultEditSettings } = await import("@/core/entities/edit-settings")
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
  resetModules()
  vi.clearAllMocks()
  rendered.length = 0
  linear.value = { kind: "linear", width: 4, height: 2 }
  state.catalog.thumbSigs = {}
  state.catalog.projectId = "p"
  rendering = Promise.resolve()
  stubGlobal("createImageBitmap", async () => ({ width: 4, height: 2, close: vi.fn() }))
  stubGlobal("OffscreenCanvas", class {})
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
    const { renderSignature, SOURCE_SIG } = await import("@/core/entities/image-record")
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
      await advanceTimers(60_000)
      expect(warmEditSource).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0) // no backoff timer was armed
      requestThumbnail(image as never) // not queued again until invalidateThumbnail
      await advanceTimers(1000)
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
      await advanceTimers(100)
      expect(warmEditSource).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("calls a thumbnail rendered before the match stale, though its signature is the record's", async () => {
    const image = await raw()
    state.catalog.images = [image]
    const { renderSignature } = await import("@/core/entities/image-record")
    state.catalog.thumbSigs = { a: renderSignature(image as never) }
    const { isThumbnailCurrent } = await load()
    expect(isThumbnailCurrent(image as never)).toBe(false)
    image.photoMatchVersion = 1
    expect(isThumbnailCurrent({ ...image } as never)).toBe(true)
  })
})

describe("a project switch while a thumbnail is rendered", () => {
  /** A photo being rendered; `finish` lets its render end. */
  async function inRender() {
    let finish!: () => void
    rendering = new Promise(res => (finish = res))
    state.catalog.images = [{ ...(await raw()), photoMatchVersion: 1, processed: true }]
    const service = await load()
    const result = service.renderThumbnailNow(state.catalog.images[0] as never)
    await waitUntil(() => expect(rendered).toHaveLength(1))
    return { service, result, finish }
  }

  it("writes nothing into the project that is open now", async () => {
    const { result, finish } = await inRender()
    state.catalog.projectId = "other"
    finish()
    expect(await result).toBe(false)
    expect(writeAsset).not.toHaveBeenCalled()
    expect(state.catalog.setThumbSig).not.toHaveBeenCalled()
  })

  it("does not record the generation when the switch lands between the file writes", async () => {
    writeAsset.mockImplementationOnce(async () => void (state.catalog.projectId = "other"))
    const { result, finish } = await inRender()
    finish()
    expect(await result).toBe(false)
    expect(state.catalog.setThumbSig).not.toHaveBeenCalled()
  })

  it("frees the renderer only after the running render, and a waiting one of the old project is not started", async () => {
    const { service, result, finish } = await inRender()
    const waiting = service.renderThumbnailNow({ ...(state.catalog.images[0] as object), id: "b" } as never)
    state.catalog.projectId = "other"
    service.disposeThumbnailRenderer()
    expect(disposeRenderer).not.toHaveBeenCalled()
    finish()
    expect(await result).toBe(false)
    expect(await waiting).toBe(false)
    expect(rendered).toHaveLength(1)
    await waitUntil(() => expect(disposeRenderer).toHaveBeenCalledTimes(1))
  })
})

describe("thumbnails wanted by cells that come and go", () => {
  /**
   * An edited RAW (its match tried, a linear source cached) whose thumbnail is behind the record.
   * @param id - The photo id.
   * @returns The record.
   */
  async function behind(id: string) {
    const image: Record<string, unknown> = { ...(await raw()), id, photoMatchVersion: 1, processed: true }
    ;(image.editSettings as { exposure: number }).exposure = 0.7
    return image
  }

  it("a photo left on its camera JPEG is looked at again only after invalidateThumbnail", async () => {
    vi.useFakeTimers()
    try {
      // An unedited, unmatched RAW with no linear source: left on its camera JPEG
      const image = await raw()
      ;(image.editSettings as { exposure: number }).exposure = 0.7
      linear.value = null
      state.catalog.images = [image]
      const { requestThumbnail, invalidateThumbnail } = await load()
      requestThumbnail(image as never)
      await advanceTimers(1000)
      const first = loadCachedLinear.mock.calls.length
      expect(first).toBeGreaterThan(0)
      requestThumbnail(image as never)
      await advanceTimers(1000)
      expect(loadCachedLinear).toHaveBeenCalledTimes(first)
      invalidateThumbnail(image as never)
      await advanceTimers(1000)
      expect(loadCachedLinear.mock.calls.length).toBeGreaterThan(first)
    } finally {
      vi.useRealTimers()
    }
  })

  it("a cell that scrolled away before its turn is skipped, the ones still on screen are rendered", async () => {
    vi.useFakeTimers()
    try {
      let finish!: () => void
      rendering = new Promise(res => (finish = res))
      state.catalog.images = [await behind("a"), await behind("b"), await behind("c")]
      const { requestThumbnail, releaseThumbnail } = await load()
      requestThumbnail(state.catalog.images[0] as never)
      await advanceTimers(200)
      expect(rendered).toHaveLength(1) // a is being rendered
      requestThumbnail(state.catalog.images[1] as never)
      requestThumbnail(state.catalog.images[2] as never)
      releaseThumbnail("b")
      releaseThumbnail("unknown") // never requested: nothing to balance
      finish()
      await advanceTimers(2000)
      expect(rendered.map(r => (r as { id: string }).id)).toEqual(["a", "c"])
    } finally {
      vi.useRealTimers()
    }
  })
})
