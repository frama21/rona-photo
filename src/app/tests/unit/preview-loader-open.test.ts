/** Opening a photo in Develop (ADR-0029): linear-first for a cached RAW, one decode per photo, superseded opens dropped. */
import { describe, it, expect, vi, beforeEach } from "vitest"

const images: Record<string, unknown> = {}
vi.mock("@/app/stores", () => ({
  useAppStore: {
    getState: () => ({
      catalog: { projectId: "p", projectSettings: { previewResolution: 1920 }, images: [], updateImage: vi.fn() }
    })
  }
}))
const readAsset = vi.fn(async () => null as Blob | null)
const writeAsset = vi.fn(async () => undefined)
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: (...a: unknown[]) => readAsset(...(a as [])),
    writeAsset: (...a: unknown[]) => writeAsset(...(a as []))
  }
}))
const loadCachedLinear = vi.fn(async (_p: string, _i: unknown) => null as unknown)
vi.mock("@/shared/services/processing/services/linear-cache.service", () => ({
  loadCachedLinear: (p: string, i: unknown) => loadCachedLinear(p, i)
}))
const decode = vi.fn()
vi.mock("@/core/codecs/decode/services/decode-image.service", () => ({
  decodeImageFile: (...a: unknown[]) => decode(...a)
}))
vi.mock("@/shared/services/catalog/services/project.service", () => ({
  getOriginalBlob: async () => new Blob(["raw"])
}))
vi.mock("@/shared/services/processing/services/thumbnail.service", () => ({ invalidateThumbnail: vi.fn() }))
const renderDisplayBitmap = vi.fn(async (..._a: unknown[]) => ({ width: 4, height: 2, close: vi.fn() }))
vi.mock("@/core/render/services/display-render.service", () => ({
  renderDisplayBitmap: (...a: unknown[]) => renderDisplayBitmap(...a)
}))

const COLOR = { camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1], asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }
const linearOf = (w = 4, h = 2) => ({
  kind: "linear",
  width: w,
  height: h,
  data: new Uint16Array(w * h * 4),
  color: COLOR
})
const raw = (id: string) => ({ id, fileName: `${id}.CR2`, mimeType: "", isRaw: true, unsupported: false })

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  decode.mockReset() // a test's never-settling decode must not leak into the next one
  Object.keys(images).forEach(k => delete images[k])
  loadCachedLinear.mockResolvedValue(null)
  readAsset.mockResolvedValue(null)
  vi.stubGlobal(
    "ImageData",
    class {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number
      ) {}
    }
  )
  vi.stubGlobal("createImageBitmap", async (src: { width: number; height: number }) => ({
    width: src.width,
    height: src.height,
    close: vi.fn()
  }))
})

const load = () => import("@/shared/services/processing/services/preview-loader.service")

describe("openEditSource", () => {
  it("opens a cached RAW from its linear image alone, then completes with the 8-bit rendering", async () => {
    const linear = linearOf()
    loadCachedLinear.mockResolvedValue(linear)
    const { openEditSource } = await load()
    const opened = await openEditSource(raw("a") as never)
    expect(opened?.linear).toBe(linear)
    expect(opened?.bitmap).toBeNull() // usable now; the bitmap follows
    expect(decode).not.toHaveBeenCalled()
    const source = await opened!.complete
    expect(source?.bitmap.width).toBe(4)
    // From now on the whole source is in memory.
    const again = await openEditSource(raw("a") as never)
    expect(again?.bitmap).not.toBeNull()
    expect(loadCachedLinear).toHaveBeenCalledTimes(1)
  })

  it("decodes a cold photo once, however many callers ask at the same time", async () => {
    let finish!: (v: unknown) => void
    decode.mockImplementation(() => new Promise(res => (finish = res)))
    const { openEditSource, loadEditSource } = await load()
    const a = openEditSource(raw("cold") as never)
    const b = loadEditSource(raw("cold") as never)
    await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(1))
    finish({ bitmap: { width: 8, height: 4, close: vi.fn() }, linear: linearOf() })
    const [opened, source] = await Promise.all([a, b])
    expect(decode).toHaveBeenCalledTimes(1)
    expect(opened?.linear).toBe(source?.linear)
  })

  it("aborts a decode when its only caller moves on, but never when someone else still needs it", async () => {
    let signal: AbortSignal | undefined
    decode.mockImplementation((_f: unknown, _q: unknown, _m: unknown, o: { signal: AbortSignal }) => {
      signal = o.signal
      return new Promise(() => undefined)
    })
    const { openEditSource } = await load()
    const controller = new AbortController()
    void openEditSource(raw("x") as never, controller.signal)
    await vi.waitFor(() => expect(signal).toBeDefined())
    controller.abort()
    expect(signal!.aborted).toBe(true)

    signal = undefined
    const solo = new AbortController()
    void openEditSource(raw("y") as never, solo.signal)
    const { loadEditSource } = await load()
    void loadEditSource(raw("y") as never) // e.g. the masking panel: it always needs the result
    await vi.waitFor(() => expect(signal).toBeDefined())
    solo.abort()
    expect(signal!.aborted).toBe(false)
  })

  it("a superseded decode is not turned into a failure elsewhere: the source is simply null", async () => {
    decode.mockRejectedValue(new DOMException("superseded", "AbortError"))
    const { openEditSource } = await load()
    expect(await openEditSource(raw("z") as never)).toBeNull()
  })
})

describe("openEditSource — cold RAW from its import preview (ADR-0030)", () => {
  /** The import-time JPEG of photo `r`, 1920 × 1440 (a Blob the stubbed createImageBitmap can size). */
  const previewBlob = (w = 1920, h = 1440) => Object.assign(new Blob(["jpg"]), { width: w, height: h })
  const rawWithSize = (w: number, h: number) => ({ ...raw("r"), dimensions: { width: w, height: h } })
  const onlyImportPreview = (blob: Blob) =>
    readAsset.mockImplementation(async (...a: unknown[]) => (a[2] === "r.jpg" ? blob : null))

  it("edits from the preview at once and swaps in the decoded RAW when it lands", async () => {
    onlyImportPreview(previewBlob())
    let finish!: (v: unknown) => void
    decode.mockImplementation(() => new Promise(res => (finish = res)))
    const { openEditSource } = await load()
    const opened = await openEditSource(rawWithSize(4000, 3000) as never)
    expect(opened?.preview).toBe(true)
    expect(opened?.linear).toBeNull()
    expect(opened?.bitmap?.width).toBe(1920)
    await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(1)) // the real decode is already running
    const linear = linearOf()
    finish({ bitmap: { width: 1920, height: 1440, close: vi.fn() }, linear })
    const full = await opened!.complete
    expect(full?.linear).toBe(linear)
  })

  it("does not use a preview whose shape differs from the photo's (a crop would land elsewhere)", async () => {
    onlyImportPreview(previewBlob(1920, 1080)) // 16:9 preview of a 4:3 photo
    decode.mockResolvedValue({ bitmap: { width: 8, height: 6, close: vi.fn() }, linear: linearOf() })
    const { openEditSource } = await load()
    const opened = await openEditSource(rawWithSize(4000, 3000) as never)
    expect(opened?.preview).toBeUndefined()
    expect(opened?.linear).not.toBeNull() // waited for the real decode, as before
  })

  it("falls back to waiting for the decode when no preview was stored", async () => {
    decode.mockResolvedValue({ bitmap: { width: 8, height: 6, close: vi.fn() }, linear: linearOf() })
    const { openEditSource } = await load()
    const opened = await openEditSource(rawWithSize(4000, 3000) as never)
    expect(opened?.preview).toBeUndefined()
  })

  it("still aborts the decode when the user moves on during the preview stage", async () => {
    onlyImportPreview(previewBlob())
    let signal: AbortSignal | undefined
    decode.mockImplementation((_f: unknown, _q: unknown, _m: unknown, o: { signal: AbortSignal }) => {
      signal = o.signal
      return new Promise(() => undefined)
    })
    const { openEditSource } = await load()
    const controller = new AbortController()
    const opened = await openEditSource(rawWithSize(4000, 3000) as never, controller.signal)
    expect(opened?.preview).toBe(true)
    await vi.waitFor(() => expect(signal).toBeDefined())
    controller.abort()
    expect(signal!.aborted).toBe(true)
  })
})

describe("prefetchEditSource", () => {
  it("reads a neighbour's linear image ahead so its open needs no read, and keeps only a few", async () => {
    const { prefetchEditSource, openEditSource } = await load()
    for (const id of ["n1", "n2", "n3"]) {
      loadCachedLinear.mockResolvedValueOnce(linearOf())
      await prefetchEditSource(raw(id) as never)
    }
    loadCachedLinear.mockClear()
    await openEditSource(raw("n3") as never)
    expect(loadCachedLinear).not.toHaveBeenCalled() // the newest is still held
    await openEditSource(raw("n1") as never)
    expect(loadCachedLinear).toHaveBeenCalledTimes(1) // the oldest was let go (bounded memory)
  })

  it("never decodes a neighbour without a cache: it opens on its camera JPEG and decodes then (ADR-0033)", async () => {
    decode.mockResolvedValue({ bitmap: { width: 8, height: 4, close: vi.fn() }, linear: linearOf() })
    const { prefetchEditSource } = await load()
    await prefetchEditSource(raw("cold") as never)
    expect(loadCachedLinear).toHaveBeenCalledTimes(1)
    expect(decode).not.toHaveBeenCalled()
  })

  it("ignores photos that have no linear source", async () => {
    const { prefetchEditSource } = await load()
    await prefetchEditSource({ ...raw("jpg"), isRaw: false } as never)
    await prefetchEditSource({ ...raw("enh"), enhanced: {} } as never)
    expect(loadCachedLinear).not.toHaveBeenCalled()
    expect(decode).not.toHaveBeenCalled()
  })
})

describe("loadEditBitmap — the 8-bit source of Auto, AI masks, Upright and AI Enhance", () => {
  const match = { curve: { contrast: 1.2, pivot: 0.6, white: 1.2 }, saturation: 1.05, sectors: [] }
  const matched = (id: string) => ({ ...raw(id), editSettings: { cameraProfile: { id: "lumen-color", match } } })

  it("is rendered in a matched RAW's camera look (ADR-0032), once per photo and match", async () => {
    const linear = linearOf()
    loadCachedLinear.mockResolvedValue(linear)
    const { loadEditBitmap } = await load()
    const first = await loadEditBitmap(matched("m") as never)
    expect(renderDisplayBitmap).toHaveBeenCalledWith(linear, match)
    expect(await loadEditBitmap(matched("m") as never)).toBe(first)
    expect(renderDisplayBitmap).toHaveBeenCalledTimes(1)
  })

  it("stays the open source's bitmap for a RAW without a match", async () => {
    loadCachedLinear.mockResolvedValue(linearOf())
    const { loadEditBitmap, loadEditSource } = await load()
    const image = { ...raw("u"), editSettings: { cameraProfile: { id: "lumen-color" } } }
    expect(await loadEditBitmap(image as never)).toBe((await loadEditSource(image as never))?.bitmap)
    expect(renderDisplayBitmap).not.toHaveBeenCalled()
  })
})
