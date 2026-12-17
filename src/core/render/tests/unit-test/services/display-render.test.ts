/** A linear RAW as a display bitmap (on the GPU, else converted on the CPU), and the per-photo cache of matched ones. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { waitUntil } from "@/test/wait"
import { FakeImageData, stubCanvas } from "../../../../../test/render-fake-canvas"

const createRenderer = vi.fn()
await mockModule("@/core/render/services/renderer.service", () => ({
  createRenderer: (...a: unknown[]) => createRenderer(...a)
}))

const linear = (width = 2) => ({
  kind: "linear" as const,
  width,
  height: 1,
  data: new Uint16Array(width * 4).fill(0x3800),
  color: {
    asShotKelvin: 5000,
    asShotTint: 0,
    baselineExposure: 0,
    camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1] as const
  }
})
const MATCH = { curve: { contrast: 0.2, pivot: 0.4, white: 1 }, saturation: 0.1, sectors: [] }

const gpu = (snap: unknown = { width: 2, height: 1, close: vi.fn() }) => ({
  isAvailable: true,
  setImage: vi.fn(),
  render: vi.fn(),
  snapshot: vi.fn(async () => snap),
  dispose: vi.fn()
})

beforeEach(() => {
  resetModules()
  createRenderer.mockReset()
  stubCanvas()
  stubGlobal("createImageBitmap", async (image: unknown) => ({ image, close: vi.fn() }))
})
afterEach(() => unstubAllGlobals())

const service = () => import("../../../services/display-render.service")

describe("renderDisplayBitmap", () => {
  it("renders the linear photo uncropped in its camera look and returns the snapshot", async () => {
    const snap = { close: vi.fn() }
    const renderer = gpu(snap)
    createRenderer.mockResolvedValue(renderer)
    const { renderDisplayBitmap } = await service()
    const source = linear()
    expect<unknown>(await renderDisplayBitmap(source, MATCH)).toBe(snap)
    expect(renderer.setImage).toHaveBeenCalledWith(source)
    const [settings, masks, opts] = renderer.render.mock.calls[0]
    expect([settings.cameraProfile.match, masks, opts]).toEqual([MATCH, [], { applyCrop: false, grainSeed: 1 }])
  })

  it("sizes its one canvas to each photo, one photo at a time", async () => {
    const order: string[] = []
    const renderer = gpu()
    renderer.snapshot.mockImplementation(async () => {
      order.push("snapshot")
      return {}
    })
    renderer.setImage.mockImplementation((s: { width: number }) => order.push(`image ${s.width}`))
    createRenderer.mockResolvedValue(renderer)
    const { renderDisplayBitmap } = await service()
    await Promise.all([renderDisplayBitmap(linear(2)), renderDisplayBitmap(linear(4))])
    expect(order).toEqual(["image 2", "snapshot", "image 4", "snapshot"])
    expect(createRenderer).toHaveBeenCalledTimes(1)
    expect(createRenderer.mock.calls[0][0]).toMatchObject({ width: 4, height: 1 })
    expect(createRenderer.mock.calls[0][1]).toBe("auto")
  })

  it.each([
    ["there is no renderer", null],
    ["the renderer is unavailable", { ...gpu(), isAvailable: false }],
    ["the snapshot fails", gpu(null)]
  ])("converts on the CPU when %s", async (_why, renderer) => {
    createRenderer.mockResolvedValue(renderer)
    const { renderDisplayBitmap } = await service()
    const out = (await renderDisplayBitmap(linear())) as unknown as { image: FakeImageData }
    expect([out.image.width, out.image.height]).toEqual([2, 1])
    expect(out.image.data[3]).toBe(255)
    expect(out.image.data[0]).toBeGreaterThan(0)
  })

  it("does not let a failed render block the next one", async () => {
    const renderer = gpu()
    renderer.render.mockImplementationOnce(() => {
      throw new Error("lost")
    })
    createRenderer.mockResolvedValue(renderer)
    const { renderDisplayBitmap } = await service()
    await expect(renderDisplayBitmap(linear())).rejects.toThrow("lost")
    await expect(renderDisplayBitmap(linear())).resolves.toBeDefined()
  })
})

describe("MatchedBitmaps", () => {
  const setup = async () => {
    createRenderer.mockResolvedValue(null)
    const { MatchedBitmaps } = await import("../../../services/matched-bitmap.service")
    return new MatchedBitmaps()
  }

  it("keeps one bitmap per photo and match, closing the replaced and the dropped ones", async () => {
    const cache = await setup()
    const first = cache.entry("a", linear(), MATCH)
    expect(cache.entry("a", linear(), MATCH)).toBe(first)
    const second = cache.entry("a", linear(), { ...MATCH, saturation: 0.5 })
    expect([cache.holds("a", first), cache.holds("a", second), [...cache.keys()]]).toEqual([false, true, ["a"]])
    const old = await first.bitmap
    await waitUntil(() => expect(old.close).toHaveBeenCalledTimes(1))
    cache.drop("a")
    expect([...cache.keys()]).toEqual([])
    const last = await second.bitmap
    await waitUntil(() => expect(last.close).toHaveBeenCalledTimes(1))
  })

  it("drops a photo whose render failed without an unhandled rejection", async () => {
    const cache = await setup()
    stubGlobal("createImageBitmap", async () => Promise.reject(new Error("no memory")))
    const entry = cache.entry("a", linear(), MATCH)
    cache.drop("a")
    await expect(entry.bitmap).rejects.toThrow("no memory")
  })
})
