import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { unstubAllGlobals } from "@/test/globals"
import { createTileRenderer } from "../../../services/tile-renderer.service"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { linearToDisplayRgba } from "../../../../color/helpers"
import { detailScaleFor } from "../../../../render/helpers/detail-scale.helpers"
import type { TileRendererSetup } from "../../../types/tiled-render.types"
import type { TileSpec } from "../../../../render/types/tile.types"
import { FakeCanvas, installFakeCanvas } from "../../../../../test/export-fake-canvas"

const createRenderer = vi.fn()
await mockModule("@/core/render/services/renderer.service", () => ({
  createRenderer: (...a: unknown[]) => createRenderer(...a)
}))

/** A GPU renderer that records what it is given. */
function gpu(over: Record<string, unknown> = {}) {
  return {
    backend: "webgpu",
    isAvailable: true,
    supportsHighBitDepth: () => true,
    setLUT: vi.fn(),
    setMaskBitmap: vi.fn(),
    setImage: vi.fn(),
    render: vi.fn(),
    readFloatRGBA: vi.fn(async () => ({ data: new Float32Array([0.5, 2, -1, 1]), width: 1, height: 1 })),
    dispose: vi.fn(),
    ...over
  }
}

const rgba8: TileRendererSetup = { sourceKind: "rgba8", lut: null, aiMaskBitmaps: [] }
const color = { camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1], asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }
const linear = { sourceKind: "linear", color, lut: null, aiMaskBitmaps: [] } as unknown as TileRendererSetup

/** Four RGBA pixels, 2×2: red, green, blue, white. */
const quad = () => new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255])

const spec = (width: number, height: number, source = 2): TileSpec => ({
  outputWidth: width,
  outputHeight: height,
  rect: { x: 0, y: 0, width, height },
  sourceWidth: source,
  sourceHeight: source,
  sourceRegion: { x: 0, y: 0, width: source, height: source }
})

beforeEach(() => {
  installFakeCanvas()
  createRenderer.mockReset()
})
afterEach(() => unstubAllGlobals())

describe("createTileRenderer on a GPU", () => {
  it("uploads the LUT and AI masks once, and reports the renderer's capabilities", async () => {
    const r = gpu()
    createRenderer.mockResolvedValue(r)
    const lut = { size: 2 }
    const bitmap = {} as ImageBitmap
    const t = await createTileRenderer("webgpu", {
      ...rgba8,
      lut: lut as never,
      aiMaskBitmaps: [{ id: "m1", bitmap }]
    })
    expect(createRenderer).toHaveBeenCalledWith(expect.anything(), "webgpu")
    expect(r.setLUT).toHaveBeenCalledWith(lut)
    expect(r.setMaskBitmap).toHaveBeenCalledWith("m1", bitmap)
    expect([t!.backend, t!.highBitDepth]).toEqual(["webgpu", true])
  })

  it.each([
    ["no renderer", null],
    ["an unavailable one", gpu({ isAvailable: false })],
    ["another backend than asked", gpu({ backend: "webgl2" })]
  ])("returns null for %s and frees it", async (_name, r) => {
    createRenderer.mockResolvedValue(r)
    expect(await createTileRenderer("webgpu", rgba8)).toBeNull()
    if (r) expect(r.dispose).toHaveBeenCalled()
  })

  it("uploads 8-bit regions as ImageData and linear ones as half floats with the camera colour", async () => {
    const r = gpu()
    createRenderer.mockResolvedValue(r)
    const rect = { x: 0, y: 0, width: 2, height: 2 }
    ;(await createTileRenderer("webgpu", rgba8))!.setSource(quad(), rect)
    expect(r.setImage.mock.lastCall![0]).toMatchObject({ width: 2, height: 2 })
    expect(Array.from(r.setImage.mock.lastCall![0].data)).toEqual(Array.from(quad()))
    const half = new Uint8Array(new Uint16Array([1, 2, 3, 4]).buffer)
    ;(await createTileRenderer("webgpu", linear))!.setSource(half, { x: 0, y: 0, width: 1, height: 1 })
    const image = r.setImage.mock.lastCall![0]
    expect(image).toMatchObject({ kind: "linear", width: 1, height: 1, color })
    expect(Array.from(image.data)).toEqual([1, 2, 3, 4])
  })

  it("uploads a display source as half floats", async () => {
    const r = gpu()
    createRenderer.mockResolvedValue(r)
    const half = new Uint8Array(new Uint16Array([1, 2, 3, 4]).buffer)
    const setup = { ...rgba8, sourceKind: "display" as const }
    ;(await createTileRenderer("webgpu", setup))!.setSource(half, { x: 0, y: 0, width: 1, height: 1 })
    expect(r.setImage.mock.lastCall![0]).toMatchObject({ kind: "display", width: 1, height: 1 })
  })

  it("sizes the canvas to the tile, renders it with the export's detail scale, and frees everything", async () => {
    const r = gpu()
    createRenderer.mockResolvedValue(r)
    const t = (await createTileRenderer("webgpu", rgba8, { outputSharpen: 0.4, fullLongEdge: 8000 }))!
    const canvas = createRenderer.mock.calls[0][0] as FakeCanvas
    t.resize(64, 32)
    expect([canvas.width, canvas.height]).toEqual([64, 32])
    const settings = createDefaultEditSettings()
    const s = spec(1000, 500, 4000)
    t.renderTile(settings, [], 9, s)
    const detailScale = detailScaleFor(
      { width: 1000, height: 500 },
      { width: 4000, height: 4000 },
      settings,
      true,
      8000
    )
    expect(r.render).toHaveBeenCalledWith(settings, [], {
      applyCrop: true,
      grainSeed: 9,
      tile: s,
      detailScale,
      outputSharpen: 0.4
    })
    expect(Array.from((await t.readTile(16))!)).toEqual([32768, 65535, 0, 65535])
    t.dispose()
    expect(r.dispose).toHaveBeenCalled()
    expect([canvas.width, canvas.height]).toEqual([0, 0])
  })
})

describe("createTileRenderer on the CPU", () => {
  it("copies the tile's part of the source unchanged under default settings", async () => {
    const t = (await createTileRenderer("cpu", rgba8))!
    expect([t.backend, t.highBitDepth]).toEqual(["cpu", false])
    expect(await t.readTile(8)).toBeNull()
    t.setSource(quad(), { x: 0, y: 0, width: 2, height: 2 })
    t.resize(2, 2)
    t.renderTile(createDefaultEditSettings(), [], 0, spec(2, 2))
    expect(Array.from((await t.readTile(8))!)).toEqual(Array.from(quad()))
    const wide = (await t.readTile(16))!
    expect(wide).toBeInstanceOf(Uint16Array)
    expect(Array.from(wide.subarray(0, 4))).toEqual([65535, 0, 0, 65535])
    t.dispose()
    expect(await t.readTile(8)).toBeNull()
  })

  it("samples only the crop window when the crop is enabled", async () => {
    const t = (await createTileRenderer("cpu", rgba8))!
    const settings = createDefaultEditSettings()
    settings.crop = { ...settings.crop, enabled: true, rect: { x: 0.5, y: 0.5, width: 0.5, height: 0.5 } }
    t.setSource(quad(), { x: 0, y: 0, width: 2, height: 2 })
    t.resize(1, 1)
    t.renderTile(settings, [], 0, spec(1, 1))
    expect(Array.from((await t.readTile(8))!)).toEqual([255, 255, 255, 255]) // the bottom-right pixel
  })

  const [red, green, blue, white] = [0, 1, 2, 3].map(i => Array.from(quad().subarray(i * 4, i * 4 + 4)))

  /** The 2×2 quad rendered with a geometry edit, as four pixels. */
  async function turned(geometry: object): Promise<number[][]> {
    const t = (await createTileRenderer("cpu", rgba8))!
    const settings = createDefaultEditSettings()
    Object.assign(settings.geometry, geometry)
    t.setSource(quad(), { x: 0, y: 0, width: 2, height: 2 })
    t.resize(2, 2)
    t.renderTile(settings, [], 0, spec(2, 2))
    const out = Array.from((await t.readTile(8))!)
    return [0, 4, 8, 12].map(i => out.slice(i, i + 4))
  }

  it.each([
    ["flipped horizontally", { flipH: true }, [green, red, white, blue]],
    ["flipped vertically", { flipV: true }, [blue, white, red, green]],
    ["turned 90° clockwise", { rotate90: 90 }, [blue, red, white, green]],
    ["turned 180°", { rotate90: 180 }, [white, blue, green, red]],
    ["turned 270°", { rotate90: 270 }, [green, white, red, blue]]
  ])("applies the geometry: %s", async (_name, geometry, expected) => {
    expect(await turned(geometry)).toEqual(expected)
  })

  it("rounds a display source to 8 bits", async () => {
    const t = (await createTileRenderer("cpu", { ...rgba8, sourceKind: "display" }))!
    const data = new Uint16Array([0x3800, 0x3c00, 0, 0x3c00]) // half floats: 0.5, 1, 0, alpha 1
    t.setSource(new Uint8Array(data.buffer), { x: 0, y: 0, width: 1, height: 1 })
    t.resize(1, 1)
    t.renderTile(createDefaultEditSettings(), [], 0, spec(1, 1, 1))
    expect(Array.from((await t.readTile(8))!)).toEqual([128, 255, 0, 255])
  })

  it("shows a linear source as-shot", async () => {
    const t = (await createTileRenderer("cpu", linear))!
    const data = new Uint16Array([0x3800, 0x3800, 0x3800, 0x3c00]) // half floats: 0.5 grey, alpha 1
    const expected = linearToDisplayRgba(
      { kind: "linear", width: 1, height: 1, data, color: color as never },
      undefined
    )
    t.setSource(new Uint8Array(data.buffer), { x: 0, y: 0, width: 1, height: 1 })
    t.resize(1, 1)
    t.renderTile(createDefaultEditSettings(), [], 0, spec(1, 1, 1))
    expect(Array.from((await t.readTile(8))!)).toEqual(Array.from(expected))
    expect(expected[0]).toBeGreaterThan(128)
  })
})
