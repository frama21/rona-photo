import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { ZoomSession } from "../../../services/zoom-tiles.service"
import { memoryTileBacking, SourceTileCache } from "../../../services/source-tile-cache.service"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import type { RetouchSpot } from "../../../../entities/edit-settings/types/edit-settings.types"
import type { ZoomOpenJob, ZoomTileRequest } from "../../../types/zoom-tiles.types"
import type { TileRect } from "../../../../render/types/tile.types"
import { installFakeCanvas } from "../../../../../test/export-fake-canvas"

const m = {
  detect: vi.fn(),
  decode: vi.fn(),
  bake: vi.fn(),
  create: vi.fn()
}
await mockModule("@/core/export/services/export-capabilities.service", async orig => ({
  ...orig,
  detectExportCapabilities: m.detect
}))
await mockModule("@/core/export/services/source-decode.service", () => ({ decodeIntoCache: m.decode }))
await mockModule("@/core/export/services/retouch-bake.service", () => ({ bakeRetouchIntoCache: m.bake }))
await mockModule("@/core/export/services/tile-renderer.service", () => ({ createTileRenderer: m.create }))

const caps = { webgpu: { maxTextureDimension2D: 8192, maxBufferSize: 0 }, webgl2: null, workerWebgl2: false }

/** A renderer whose pixel (x, y) of the padded tile has red = x, green = y in output coordinates. */
function renderer(over: Record<string, unknown> = {}) {
  let rect: TileRect = { x: 0, y: 0, width: 0, height: 0 }
  return {
    backend: "webgpu",
    setSource: vi.fn(),
    resize: vi.fn(),
    renderTile: vi.fn((_s, _m, _g, spec) => (rect = spec.rect)),
    readTile: vi.fn(async (): Promise<Uint8Array | null> => {
      const out = new Uint8Array(rect.width * rect.height * 4)
      for (let y = 0; y < rect.height; y++)
        for (let x = 0; x < rect.width; x++) out.set([rect.x + x, rect.y + y, 0, 255], (y * rect.width + x) * 4)
      return out
    }),
    dispose: vi.fn(),
    ...over
  }
}

let cache: SourceTileCache
let disposed: ReturnType<typeof vi.fn>
const mask = () => ({ id: "m", bitmap: { close: vi.fn() } as unknown as ImageBitmap })
const spot = (id: string) => ({ id }) as RetouchSpot

const openJob = (over: Partial<ZoomOpenJob> = {}) =>
  ({
    imageId: "i",
    source: new Blob(["x"]),
    sourceName: "a.jpg",
    sourceFormat: "image",
    sourceWidth: 100,
    sourceHeight: 80,
    gpuBackend: "auto",
    hints: {},
    retouch: [],
    setup: { lut: null, aiMaskBitmaps: [] },
    ...over
  }) as unknown as ZoomOpenJob

const request = (over: Partial<ZoomTileRequest> = {}): ZoomTileRequest => ({
  settings: createDefaultEditSettings(),
  masks: [],
  grainSeed: 3,
  outputWidth: 100,
  outputHeight: 80,
  tiles: [{ x: 40, y: 20, width: 4, height: 2 }],
  ...over
})

async function session(over: Partial<ZoomOpenJob> = {}): Promise<ZoomSession> {
  const out = await ZoomSession.start(openJob(over))
  if (!("session" in out)) throw new Error(out.reason)
  return out.session
}

/** Renders a request and collects the tiles handed over. */
async function render(s: ZoomSession, req = request(), signal = new AbortController().signal) {
  const tiles: Array<{ rect: TileRect; data: Uint8ClampedArray; width: number; height: number }> = []
  await s.render(req, (rect, bitmap) => tiles.push({ rect, ...(bitmap as unknown as ImageData) }), signal)
  return tiles
}

beforeEach(async () => {
  installFakeCanvas()
  // Keep the pixel data reachable through the spread in `render`.
  stubGlobal("createImageBitmap", async (i: ImageData) => ({ data: i.data, width: i.width, height: i.height }))
  vi.resetAllMocks()
  disposed = vi.fn(async () => undefined)
  cache = new SourceTileCache(100, 80, 4, memoryTileBacking(), disposed as () => Promise<void>)
  await cache.writeImage(new Uint8Array(100 * 80 * 4))
  m.detect.mockResolvedValue(caps)
  m.decode.mockImplementation(async () => ({ cache, kind: "rgba8", fromEmbeddedPreview: false }))
  m.create.mockImplementation(async () => renderer())
})
afterEach(() => unstubAllGlobals())

describe("ZoomSession.start", () => {
  it("decodes into its own job folder, bakes the spots and reports the source size", async () => {
    const s = await session({ retouch: [spot("a")] })
    expect([s.width, s.height]).toEqual([100, 80])
    expect(m.decode.mock.calls[0][0]).toMatchObject({ imageId: "i", jobId: expect.stringMatching(/^zoom-/) })
    expect(m.bake).toHaveBeenCalledWith(cache, [spot("a")], undefined)
    expect(m.create).toHaveBeenCalledWith("webgpu", expect.objectContaining({ sourceKind: "rgba8" }), {
      outputSharpen: 0,
      fullLongEdge: 100
    })
  })

  it("is unavailable without a GPU, before decoding anything", async () => {
    m.detect.mockResolvedValue({ webgpu: null, webgl2: null, workerWebgl2: false })
    expect(await ZoomSession.start(openJob())).toEqual({ ok: false, reason: "unavailable" })
    expect(m.decode).not.toHaveBeenCalled()
  })

  it.each([
    ["ExportStorageError", "storage"],
    ["Error", "decode"]
  ])("reports a decode failure named %s as %s", async (name, reason) => {
    m.decode.mockRejectedValue(Object.assign(new Error("x"), { name }))
    expect<unknown>(await ZoomSession.start(openJob())).toEqual({ ok: false, reason })
  })

  it("frees the cache when baking fails", async () => {
    m.bake.mockRejectedValue(new Error("x"))
    expect(await ZoomSession.start(openJob())).toEqual({ ok: false, reason: "decode" })
    expect(disposed).toHaveBeenCalled()
  })

  it.each([
    ["none starts", async () => null],
    ["starting throws", async () => Promise.reject(new Error("x"))]
  ])("frees the cache and the mask bitmaps when %s", async (_how, impl) => {
    m.create.mockImplementation(impl)
    const a = mask()
    const out = await ZoomSession.start(openJob({ setup: { lut: null, aiMaskBitmaps: [a] } }))
    expect(out).toEqual({ ok: false, reason: "unavailable" })
    expect(a.bitmap.close).toHaveBeenCalled()
    expect(disposed).toHaveBeenCalled()
  })

  it("tries the next GPU backend and never the CPU", async () => {
    m.detect.mockResolvedValue({
      ...caps,
      webgl2: { maxTextureSize: 8192, maxRenderbufferSize: 8192 },
      workerWebgl2: true
    })
    m.create.mockResolvedValue(null)
    await ZoomSession.start(openJob())
    expect(m.create.mock.calls.map(c => c[0])).toEqual(["webgpu", "webgl2"])
  })
})

describe("ZoomSession.render", () => {
  it("hands over each tile with the halo cropped away", async () => {
    const [tile] = await render(await session())
    expect(tile.rect).toEqual({ x: 40, y: 20, width: 4, height: 2 })
    expect([tile.width, tile.height]).toEqual([4, 2])
    const at = (x: number, y: number) => Array.from(tile.data.subarray((y * 4 + x) * 4, (y * 4 + x) * 4 + 2))
    expect([at(0, 0), at(3, 1)]).toEqual([
      [40, 20],
      [43, 21]
    ])
  })

  it("renders nothing once cancelled, and stops after the tile in progress", async () => {
    const s = await session()
    const stop = new AbortController()
    const two = request({ tiles: [request().tiles[0], { x: 0, y: 0, width: 2, height: 2 }] })
    const seen: TileRect[] = []
    await s.render(two, rect => (seen.push(rect), stop.abort()), stop.signal)
    expect(seen).toHaveLength(1)
    expect(await render(s, two, stop.signal)).toEqual([])
  })

  it("applies a new setup even when cancelled: old bitmaps closed, renderer rebuilt", async () => {
    const [old, next] = [mask(), mask()]
    const s = await session({ setup: { lut: null, aiMaskBitmaps: [old] } })
    const first = await m.create.mock.results[0].value
    const stop = new AbortController()
    stop.abort()
    await render(s, request({ setup: { lut: null, aiMaskBitmaps: [next] } }), stop.signal)
    expect(old.bitmap.close).toHaveBeenCalled()
    expect(first.dispose).toHaveBeenCalled()
    expect(m.create.mock.lastCall![1].aiMaskBitmaps).toEqual([next])
    await s.dispose()
    expect(next.bitmap.close).toHaveBeenCalled()
  })

  it("decodes again after a failed re-decode instead of reading the freed cache", async () => {
    const s = await session({ retouch: [spot("a")] })
    const run = (retouch: RetouchSpot[]) =>
      s.render(
        request({ settings: { ...createDefaultEditSettings(), retouch } }),
        () => undefined,
        new AbortController().signal
      )
    await run([spot("a")])
    const decodes = m.decode.mock.calls.length
    m.decode.mockRejectedValueOnce(new Error("disk"))
    await expect(run([])).rejects.toThrow("disk")
    await run([spot("a")])
    expect(m.decode.mock.calls).toHaveLength(decodes + 2)
  })

  it("bakes only the added spots, and decodes again when a spot changed", async () => {
    const s = await session({ retouch: [spot("a")] })
    const withSpots = (...ids: string[]) => {
      const req = request({ tiles: [] })
      req.settings.retouch = ids.map(spot)
      return req
    }
    m.bake.mockClear()
    await render(s, withSpots("a", "b"))
    expect(m.bake.mock.calls.map(c => c[1])).toEqual([[spot("b")]])
    expect(m.decode).toHaveBeenCalledTimes(1)
    await render(s, withSpots("a", "b"))
    expect(m.bake).toHaveBeenCalledTimes(1)
    await render(s, withSpots("c"))
    expect(disposed).toHaveBeenCalledTimes(1)
    expect(m.decode).toHaveBeenCalledTimes(2)
    expect(m.bake.mock.lastCall![1]).toEqual([spot("c")])
  })

  // The broken parts are built inside the test: `vi.resetAllMocks()` in beforeEach would wipe the implementation of
  // mocks created while the table is built (bun resets to a no-op where Vitest restored the original).
  it.each([
    ["loses its context", () => ({ readTile: vi.fn(async () => null) })],
    [
      "throws",
      () => ({
        setSource: vi.fn(() => {
          throw new Error("lost")
        })
      })
    ]
  ])("retries a tile on a new renderer when the first one %s", async (_how, makeBroken) => {
    m.create.mockResolvedValueOnce(renderer(makeBroken()))
    expect(await render(await session())).toHaveLength(1)
    expect(m.create).toHaveBeenCalledTimes(2)
  })

  it("gives a tile up after two failures", async () => {
    m.create.mockImplementation(async () => renderer({ readTile: async () => null }))
    expect(await render(await session())).toEqual([])
  })

  it("gives a tile up when no renderer can be rebuilt", async () => {
    m.create.mockResolvedValueOnce(renderer({ readTile: async () => null })).mockResolvedValue(null)
    expect(await render(await session())).toEqual([])
    expect(m.create).toHaveBeenCalledTimes(2)
  })

  it("skips a tile whose source exceeds the texture limit", async () => {
    m.detect.mockResolvedValue({ ...caps, webgpu: { maxTextureDimension2D: 16, maxBufferSize: 0 } })
    const r = renderer()
    m.create.mockResolvedValue(r)
    expect(await render(await session())).toEqual([])
    expect(r.setSource).not.toHaveBeenCalled()
  })

  it("dispose frees the renderer and the cache", async () => {
    const r = renderer()
    m.create.mockResolvedValue(r)
    const s = await session()
    await s.dispose()
    expect(r.dispose).toHaveBeenCalled()
    expect(disposed).toHaveBeenCalled()
  })
})
