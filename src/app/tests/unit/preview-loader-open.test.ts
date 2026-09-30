/** Opening a photo in Develop (ADR-0029): linear-first for a cached RAW, one decode per photo, superseded opens dropped. */
import { describe, it, expect, vi, beforeEach } from "vitest"

const images: Record<string, unknown> = {}
vi.mock("@/app/stores", () => ({
  useAppStore: {
    getState: () => ({
      catalog: { projectId: "p", projectSettings: { previewResolution: 1920 }, updateImage: vi.fn() }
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
const warmUp = vi.hoisted(() => ({ value: false }))
vi.mock("@/shared/services/catalog/helpers/import-profile.helper", () => ({
  importProfile: () => ({ concurrency: 1, warmUp: warmUp.value })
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
  warmUp.value = false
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

  it("decodes a neighbour without a cache in the background only on devices that can afford it", async () => {
    decode.mockResolvedValue({ bitmap: { width: 8, height: 4, close: vi.fn() }, linear: linearOf() })
    const { prefetchEditSource } = await load()
    await prefetchEditSource(raw("cold1") as never)
    expect(decode).not.toHaveBeenCalled()
    warmUp.value = true
    await prefetchEditSource(raw("cold2") as never)
    expect(decode).toHaveBeenCalledTimes(1)
  })

  it("a read-ahead decode is low priority, and opening that photo meanwhile promotes it instead of decoding twice", async () => {
    warmUp.value = true
    let opts: { priority: { level: number } } | undefined
    let finish!: (v: unknown) => void
    decode.mockImplementation((_f: unknown, _q: unknown, _m: unknown, o: { priority: { level: number } }) => {
      opts = o
      return new Promise(res => (finish = res))
    })
    const { prefetchEditSource, openEditSource } = await load()
    void prefetchEditSource(raw("next") as never)
    await vi.waitFor(() => expect(opts).toBeDefined())
    expect(opts!.priority.level).toBe(1)
    const opened = openEditSource(raw("next") as never)
    await vi.waitFor(() => expect(opts!.priority.level).toBe(0))
    finish({ bitmap: { width: 8, height: 4, close: vi.fn() }, linear: linearOf() })
    expect((await opened)?.linear).toBeTruthy()
    expect(decode).toHaveBeenCalledTimes(1)
  })

  it("stops the read-ahead when the user has moved on", async () => {
    warmUp.value = true
    let signal: AbortSignal | undefined
    decode.mockImplementation((_f: unknown, _q: unknown, _m: unknown, o: { signal: AbortSignal }) => {
      signal = o.signal
      return new Promise(() => undefined)
    })
    const { prefetchEditSource } = await load()
    const moved = new AbortController()
    void prefetchEditSource(raw("far") as never, moved.signal)
    await vi.waitFor(() => expect(signal).toBeDefined())
    moved.abort()
    expect(signal!.aborted).toBe(true)
  })

  it("ignores photos that have no linear source", async () => {
    warmUp.value = true
    const { prefetchEditSource } = await load()
    await prefetchEditSource({ ...raw("jpg"), isRaw: false } as never)
    await prefetchEditSource({ ...raw("enh"), enhanced: {} } as never)
    expect(loadCachedLinear).not.toHaveBeenCalled()
    expect(decode).not.toHaveBeenCalled()
  })
})
