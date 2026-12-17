/** Opening a photo in Develop (ADR-0029): linear-first for a cached RAW, one decode per photo, superseded opens dropped. */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { waitUntil } from "@/test/wait"

const images: Record<string, unknown> = {}
await mockModule("@/app/stores", () => ({
  useAppStore: {
    getState: () => ({
      catalog: { projectId: "p", projectSettings: { previewResolution: 1920 }, images: [], updateImage: vi.fn() }
    })
  }
}))
const readAsset = vi.fn(async () => null as Blob | null)
const writeAsset = vi.fn(async () => undefined)
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    readAsset: (...a: unknown[]) => readAsset(...(a as [])),
    writeAsset: (...a: unknown[]) => writeAsset(...(a as []))
  }
}))
const loadCachedLinear = vi.fn(async (_p: string, _i: unknown) => null as unknown)
await mockModule("@/shared/services/processing/services/linear-cache.service", () => ({
  loadCachedLinear: (p: string, i: unknown) => loadCachedLinear(p, i)
}))
const decode = vi.fn()
const interim = vi.fn()
await mockModule("@/core/codecs/decode/services/decode-image.service", () => ({
  decodeImageFile: (...a: unknown[]) => decode(...a),
  decodeRawInterim: (...a: unknown[]) => interim(...a)
}))
const profile = { concurrency: 2 }
await mockModule("@/shared/services/catalog/helpers/import-profile.helpers", () => ({
  importProfile: () => profile
}))
await mockModule("@/shared/services/catalog/services/project.service", () => ({
  getOriginalBlob: async () => new Blob(["raw"])
}))
const renderDisplayBitmap = vi.fn(async (..._a: unknown[]) => ({ width: 4, height: 2, close: vi.fn() }))
await mockModule("@/core/render/services/display-render.service", () => ({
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
  resetModules()
  vi.clearAllMocks()
  decode.mockReset() // a test's never-settling decode must not leak into the next one
  interim.mockReset().mockRejectedValue(new Error("no half-size decode")) // opt in per test
  profile.concurrency = 2
  Object.keys(images).forEach(k => delete images[k])
  loadCachedLinear.mockResolvedValue(null)
  readAsset.mockResolvedValue(null)
  stubGlobal(
    "ImageData",
    class {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number
      ) {}
    }
  )
  stubGlobal("createImageBitmap", async (src: { width: number; height: number }) => ({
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
    expect<unknown>(opened?.linear).toBe(linear)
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
    await waitUntil(() => expect(decode).toHaveBeenCalledTimes(1))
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
    await waitUntil(() => expect(signal).toBeDefined())
    controller.abort()
    expect(signal!.aborted).toBe(true)

    signal = undefined
    const solo = new AbortController()
    void openEditSource(raw("y") as never, solo.signal)
    const { loadEditSource } = await load()
    void loadEditSource(raw("y") as never) // e.g. the masking panel: it always needs the result
    await waitUntil(() => expect(signal).toBeDefined())
    solo.abort()
    expect(signal!.aborted).toBe(false)
  })

  it("a superseded decode is not turned into a failure elsewhere: the source is simply null", async () => {
    decode.mockRejectedValue(new DOMException("superseded", "AbortError"))
    const { openEditSource } = await load()
    expect(await openEditSource(raw("z") as never)).toBeNull()
  })
})

describe("openEditSource — cold RAW: camera preview, half-size source, then AHD (ADR-0050)", () => {
  /** The import-time JPEG of photo `r`, 1920 × 1440 (a Blob the stubbed createImageBitmap can size). */
  const previewBlob = (w = 1920, h = 1440) => Object.assign(new Blob(["jpg"]), { width: w, height: h })
  const rawWithSize = (w: number, h: number) => ({ ...raw("r"), dimensions: { width: w, height: h } })
  const onlyImportPreview = (blob: Blob) =>
    readAsset.mockImplementation(async (...a: unknown[]) => (a[2] === "r.jpg" ? blob : null))

  it("shows the preview view-only, offers the half-size source, then swaps in the AHD decode", async () => {
    onlyImportPreview(previewBlob())
    const half = linearOf(2, 1)
    interim.mockResolvedValue({ linear: half, fullWidth: 4000, fullHeight: 3000 })
    let finish!: (v: unknown) => void
    decode.mockImplementation(() => new Promise(res => (finish = res)))
    const { openEditSource } = await load()
    const opened = await openEditSource(rawWithSize(4000, 3000) as never)
    expect(opened?.preview).toBe(true)
    expect(opened?.linear).toBeNull()
    expect(opened?.bitmap?.width).toBe(1920)
    expect<unknown>(await opened!.interim).toBe(half)
    await waitUntil(() => expect(decode).toHaveBeenCalledTimes(1)) // the AHD decode follows the half-size one
    const linear = linearOf()
    finish({ bitmap: { width: 1920, height: 1440, close: vi.fn() }, linear })
    const full = await opened!.complete
    expect<unknown>(full?.linear).toBe(linear)
  })

  it("runs the AHD decode only after the half-size one (one LibRaw at a time)", async () => {
    onlyImportPreview(previewBlob())
    let release!: (v: unknown) => void
    interim.mockImplementation(() => new Promise(res => (release = res)))
    decode.mockResolvedValue({ bitmap: { width: 8, height: 6, close: vi.fn() }, linear: linearOf() })
    const { openEditSource } = await load()
    const opened = await openEditSource(rawWithSize(4000, 3000) as never)
    await waitUntil(() => expect(interim).toHaveBeenCalledTimes(1))
    await Promise.resolve()
    expect(decode).not.toHaveBeenCalled()
    release({ linear: linearOf(2, 1), fullWidth: 4000, fullHeight: 3000 })
    await opened!.complete
    expect(decode).toHaveBeenCalledTimes(1)
  })

  it("stays view-only until AHD when the half-size decode fails", async () => {
    onlyImportPreview(previewBlob())
    decode.mockResolvedValue({ bitmap: { width: 8, height: 6, close: vi.fn() }, linear: linearOf() })
    const { openEditSource } = await load()
    const opened = await openEditSource(rawWithSize(4000, 3000) as never)
    expect(await opened!.interim).toBeNull()
    expect((await opened!.complete)?.linear).toBeDefined()
  })

  it("decodes the half-size source once for two callers", async () => {
    onlyImportPreview(previewBlob())
    interim.mockImplementation(() => new Promise(() => undefined))
    const { openEditSource } = await load()
    await openEditSource(rawWithSize(4000, 3000) as never)
    await openEditSource(rawWithSize(4000, 3000) as never)
    await waitUntil(() => expect(interim).toHaveBeenCalledTimes(1))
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
    let interimSignal: AbortSignal | undefined
    interim.mockImplementation((_f: unknown, _m: unknown, o: { signal: AbortSignal }) => {
      interimSignal = o.signal
      return Promise.reject(new Error("stopped"))
    })
    decode.mockImplementation((_f: unknown, _q: unknown, _m: unknown, o: { signal: AbortSignal }) => {
      signal = o.signal
      return new Promise(() => undefined)
    })
    const { openEditSource } = await load()
    const controller = new AbortController()
    const opened = await openEditSource(rawWithSize(4000, 3000) as never, controller.signal)
    expect(opened?.preview).toBe(true)
    await waitUntil(() => expect(signal).toBeDefined())
    controller.abort()
    expect(signal!.aborted).toBe(true)
    expect(interimSignal).toBeDefined()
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

  it("decodes an uncached neighbour in full at background priority, and a foreground open promotes it", async () => {
    let opts: { priority: { level: number } } | undefined
    let finish!: (v: unknown) => void
    decode.mockImplementation((_f: unknown, _q: unknown, _m: unknown, o: typeof opts) => {
      opts = o
      return new Promise(res => (finish = res))
    })
    const { prefetchEditSource, loadEditSource } = await load()
    const prefetch = prefetchEditSource(raw("nb") as never)
    await waitUntil(() => expect(opts).toBeDefined())
    expect(opts!.priority.level).toBe(1)
    const open = loadEditSource(raw("nb") as never) // joins the running decode
    expect(opts!.priority.level).toBe(0)
    finish({ bitmap: { width: 8, height: 4, close: vi.fn() }, linear: linearOf() })
    await Promise.all([prefetch, open])
    expect(decode).toHaveBeenCalledTimes(1)
  })

  it("never decodes a neighbour on a constrained device: only from the cache", async () => {
    profile.concurrency = 1
    decode.mockResolvedValue({ bitmap: { width: 8, height: 4, close: vi.fn() }, linear: linearOf() })
    const { prefetchEditSource } = await load()
    await prefetchEditSource(raw("cold") as never)
    expect(loadCachedLinear).toHaveBeenCalledTimes(1)
    expect(decode).not.toHaveBeenCalled()
  })

  it("stops a neighbour's decode when the user moves on", async () => {
    let signal: AbortSignal | undefined
    decode.mockImplementation((_f: unknown, _q: unknown, _m: unknown, o: { signal: AbortSignal }) => {
      signal = o.signal
      return new Promise(() => undefined)
    })
    const { prefetchEditSource } = await load()
    const controller = new AbortController()
    void prefetchEditSource(raw("nb") as never, controller.signal)
    await waitUntil(() => expect(signal).toBeDefined())
    controller.abort()
    expect(signal!.aborted).toBe(true)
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
  const matched = (id: string) => ({ ...raw(id), editSettings: { cameraProfile: { id: "rona-color", match } } })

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
    const image = { ...raw("u"), editSettings: { cameraProfile: { id: "rona-color" } } }
    expect<unknown>(await loadEditBitmap(image as never)).toBe((await loadEditSource(image as never))?.bitmap)
    expect(renderDisplayBitmap).not.toHaveBeenCalled()
  })
})

describe("a bitmap dropped from the cache while somebody still reads it", () => {
  const match = { curve: { contrast: 1.2, pivot: 0.6, white: 1.2 }, saturation: 1.05, sectors: [] }
  const plain = (id: string) => ({ ...raw(id), editSettings: { cameraProfile: {} } }) as never
  const matched = (id: string) => ({ ...raw(id), editSettings: { cameraProfile: { match } } }) as never

  /** Opens `id` in a viewer's controller. */
  async function onScreen(id: string) {
    const loader = await load()
    const { RenderController } = await import("@/core/render/services")
    const viewer = new RenderController({} as never)
    const source = await loader.loadEditSource(plain(id))
    viewer.setSource(source!.bitmap, source!.linear)
    return { loader, viewer, close: source!.bitmap.close }
  }
  beforeEach(() => loadCachedLinear.mockImplementation(async () => linearOf()))

  it("the photo on screen survives the LRU limit and is freed when the viewer lets go", async () => {
    const { loader, viewer, close } = await onScreen("open")
    for (const id of ["1", "2", "3", "4", "5", "6"]) await loader.loadEditSource(plain(id))
    expect(close).not.toHaveBeenCalled()
    viewer.setSource(null)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it("the photo on screen survives an explicit eviction (batch sync, AI Enhance)", async () => {
    const { loader, viewer, close } = await onScreen("open")
    loader.evictEditBitmap("open")
    expect(close).not.toHaveBeenCalled()
    viewer.dispose()
    expect(close).toHaveBeenCalledTimes(1)
  })

  it("a matched rendering evicted while it was being built is rendered again, not handed out closed", async () => {
    const { loadEditBitmap, evictEditBitmap } = await load()
    const built: Array<{ open: () => void; bitmap: { close: ReturnType<typeof vi.fn> } }> = []
    const gated = () => {
      const bitmap = { width: 4, height: 2, close: vi.fn() }
      return new Promise<typeof bitmap>(res => built.push({ bitmap, open: () => res(bitmap) }))
    }
    renderDisplayBitmap.mockImplementationOnce(gated).mockImplementationOnce(gated)
    const wanted = loadEditBitmap(matched("m"))
    await waitUntil(() => expect(built).toHaveLength(1))
    evictEditBitmap("m")
    built[0].open()
    await waitUntil(() => expect(built).toHaveLength(2))
    built[1].open()
    const bitmap = await wanted
    expect(built[0].bitmap.close).toHaveBeenCalledTimes(1)
    expect<unknown>(bitmap).toBe(built[1].bitmap)
    expect(bitmap?.close).not.toHaveBeenCalled()
  })

  it("disposeEditSources frees every cached bitmap of the project that was closed", async () => {
    const { loadEditSource, loadEditBitmap, disposeEditSources } = await load()
    const a = await loadEditSource(plain("a"))
    const look = await loadEditBitmap(matched("b"))
    const b = await loadEditSource(matched("b"))
    disposeEditSources()
    await waitUntil(() => expect(look!.close).toHaveBeenCalledTimes(1))
    for (const source of [a, b]) expect(source!.bitmap.close).toHaveBeenCalledTimes(1)
    expect((await loadEditSource(plain("a")))!.bitmap).not.toBe(a!.bitmap)
  })
})
