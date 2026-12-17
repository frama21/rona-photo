import { describe, expect, it } from "bun:test"
import * as glsl from "../../../render/constants/shaders.constants"
import * as wgsl from "../../../render/constants/webgpu-shaders.constants"
import { createDefaultEditSettings } from "../../../entities/edit-settings/helpers/defaults.helpers"
import { HALO_PASSES } from "../../constants/halo.constants"
import { computeHaloPx, haloForPass } from "../../helpers/halo.helpers"
import { outputToSourceUV } from "../../helpers/tile-geometry.helpers"
import { sourceRegionForTile } from "../../helpers/tile-region.helpers"
import { memoryTileBacking, SourceTileCache } from "../../services/source-tile-cache.service"
import { padTile, renderTiled, TileRenderError } from "../../services/tiled-render.service"
import { flipRowsInPlace, tileUniforms } from "../../../render/helpers/tile-uniforms.helpers"
import type { TiledRenderJob, TileRenderer } from "../../types/tiled-render.types"
import type { TileSpec } from "../../../render/types/tile.types"

describe("halo registry", () => {
  it("covers every render pass of both backends", () => {
    const passes = new Set<string>(HALO_PASSES)
    const names = [
      ...Object.keys(glsl)
        .filter(k => k.startsWith("FRAG_"))
        .map(k => k.slice(5)),
      ...Object.keys(wgsl)
        .filter(k => k.startsWith("MODULE_"))
        .map(k => k.slice(7))
    ]
    expect(names.length).toBeGreaterThan(0)
    for (const name of names) expect(passes, `pass ${name} has no halo entry`).toContain(name)
  })

  it("takes the widest reach, even, with a safety margin", () => {
    const s = createDefaultEditSettings()
    expect(haloForPass("BLUR", s)).toBe(14)
    expect(computeHaloPx(s)).toBe(16)
    s.sharpening.radius = 30
    expect(computeHaloPx(s)).toBe(34)
  })
})

describe("tile geometry", () => {
  it("maps the output to the source unchanged without geometry", () => {
    const s = createDefaultEditSettings()
    for (const bottomUp of [false, true]) {
      const [[u, v]] = outputToSourceUV(0.25, 0.75, s, 1.5, bottomUp)
      expect(u).toBeCloseTo(0.25)
      expect(v).toBeCloseTo(0.75)
    }
  })

  it("bounds a tile's source with the filter footprint", () => {
    const s = createDefaultEditSettings()
    const r = sourceRegionForTile({ x: 100, y: 50, width: 64, height: 32 }, 1000, 500, 1000, 500, s, false)
    expect(r.x).toBeLessThanOrEqual(100)
    expect(r.y).toBeLessThanOrEqual(50)
    expect(r.x + r.width).toBeGreaterThanOrEqual(164)
    expect(r.y + r.height).toBeGreaterThanOrEqual(82)
    expect(r.width).toBeLessThan(80)
  })

  it("includes barrel-distorted edges and crop offsets", () => {
    const s = createDefaultEditSettings()
    s.crop = { ...s.crop, enabled: true, rect: { x: 0.5, y: 0.5, width: 0.5, height: 0.5 } }
    const r = sourceRegionForTile({ x: 0, y: 0, width: 10, height: 10 }, 500, 250, 1000, 500, s, false)
    expect(r.x).toBeGreaterThanOrEqual(490)
    expect(r.x).toBeLessThanOrEqual(500)
    s.crop.enabled = false
    s.lensProfile = { ...s.lensProfile, enabled: true, distortion: 100 }
    const edge = sourceRegionForTile({ x: 0, y: 200, width: 1000, height: 100 }, 1000, 500, 1000, 500, s, false)
    expect(edge.y).toBeLessThan(200) // the bulging middle of the edge reaches further than its corners
  })

  it("pads on even origins inside the frame", () => {
    expect(padTile({ x: 64, y: 33, width: 64, height: 16 }, 16, 100, 40)).toEqual({
      x: 48,
      y: 16,
      width: 52,
      height: 24
    })
    expect(padTile({ x: 0, y: 0, width: 257, height: 9 }, 16, 480, 40).width).toBe(274)
    expect(padTile({ x: 0, y: 0, width: 8, height: 8 }, 16, 100, 40)).toEqual({
      x: 0,
      y: 0,
      width: 24,
      height: 24
    })
  })

  it("places tiles in each backend's uv convention", () => {
    const spec: TileSpec = {
      outputWidth: 200,
      outputHeight: 100,
      rect: { x: 50, y: 10, width: 20, height: 30 },
      sourceWidth: 400,
      sourceHeight: 200,
      sourceRegion: { x: 100, y: 20, width: 40, height: 60 }
    }
    expect(tileUniforms(spec, 20, 30, false).tile).toEqual([50, 10, 200, 100])
    expect(tileUniforms(spec, 20, 30, true).tile).toEqual([50, 60, 200, 100])
    expect(tileUniforms(spec, 20, 30, true)).toMatchObject({ srcRegion: [100, 20, 40, 60], srcSize: [400, 200] })
    expect(tileUniforms(null, 20, 30, true, 40, 60)).toMatchObject({
      tile: [0, 0, 20, 30],
      srcRegion: [0, 0, 40, 60],
      outputWidth: 20
    })
  })

  it("flips rows in place", () => {
    const px = new Uint8Array([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3])
    flipRowsInPlace(px, 1, 3)
    expect(Array.from(px)).toEqual([3, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1])
  })
})

/**
 * A fake backend that "renders" each output pixel as a function of its absolute position, and records sizes. If any
 * tile were placed, cropped or copied wrongly the assembled image would not match the function.
 * @param failOnce - Lose the context on the first tile.
 * @returns The renderer and its log.
 */
function fakeRenderer(failOnce = false): { r: TileRenderer; log: { sizes: string[]; failures: number } } {
  let spec: TileSpec | null = null
  let failed = !failOnce
  const log = { sizes: [] as string[], failures: 0 }
  const r: TileRenderer = {
    backend: "webgpu",
    highBitDepth: true,
    setSource: () => undefined,
    resize: (w, h) => log.sizes.push(`${w}x${h}`),
    renderTile: (_s, _m, _g, sp) => {
      spec = sp
    },
    readTile: async () => {
      if (!failed) {
        failed = true
        log.failures++
        return null
      }
      const { rect } = spec!
      const out = new Uint8Array(rect.width * rect.height * 4)
      for (let y = 0; y < rect.height; y++)
        for (let x = 0; x < rect.width; x++) {
          const i = (y * rect.width + x) * 4
          out[i] = (rect.x + x) & 255
          out[i + 1] = (rect.y + y) & 255
          out[i + 2] = ((rect.x + x) >> 8) & 255
          out[i + 3] = 255
        }
      return out
    },
    dispose: () => undefined
  }
  return { r, log }
}

describe("renderTiled", () => {
  const W = 301
  const H = 77

  /**
   * Runs a tiled render and collects the output.
   * @param tileSize - Tile edge.
   * @param bandHeight - Band rows.
   * @param renderer - The fake renderer.
   * @returns The assembled RGBA image.
   */
  async function run(tileSize: number, bandHeight: number, renderer: TileRenderer): Promise<Uint8Array> {
    const image = new Uint8Array(W * H * 4)
    const cache = new SourceTileCache(W, H, 4, memoryTileBacking())
    await cache.writeImage(new Uint8Array(W * H * 4))
    const job: TiledRenderJob = {
      cache,
      settings: createDefaultEditSettings(),
      masks: [],
      grainSeed: 1,
      outputWidth: W,
      outputHeight: H,
      tileSize,
      bandHeight,
      haloPx: 16,
      bitDepth: 8,
      maxTextureSize: 4096,
      onBand: async (rows, y) => image.set(rows, y * W * 4),
      recover: async () => renderer
    }
    await renderTiled(job, renderer)
    return image
  }

  it.each([
    [64, 32],
    [257, 16],
    [16, 77]
  ])("assembles %i² tiles in %i-row bands exactly", async (tile, band) => {
    const { r } = fakeRenderer()
    const img = await run(tile, band, r)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4
        expect([img[i], img[i + 1], img[i + 2]]).toEqual([x & 255, y & 255, (x >> 8) & 255])
      }
  })

  it("retries a tile after a lost context", async () => {
    const { r, log } = fakeRenderer(true)
    const img = await run(64, 32, r)
    expect(log.failures).toBe(1)
    expect(img[(10 * W + 10) * 4]).toBe(10)
  })

  it("treats a backend that throws like a lost context", async () => {
    const { r } = fakeRenderer()
    const broken: TileRenderer = {
      ...r,
      setSource: () => {
        throw new Error("device lost")
      }
    }
    const cache = new SourceTileCache(8, 8, 4, memoryTileBacking())
    await cache.writeImage(new Uint8Array(256))
    const failed: TileRenderer[] = []
    const image = new Uint8Array(256)
    const last = await renderTiled(
      {
        cache,
        settings: createDefaultEditSettings(),
        masks: [],
        grainSeed: 1,
        outputWidth: 8,
        outputHeight: 8,
        tileSize: 8,
        bandHeight: 8,
        haloPx: 0,
        bitDepth: 8,
        maxTextureSize: 4096,
        onBand: async rows => image.set(rows),
        recover: async f => (failed.push(f), r)
      },
      broken
    )
    expect(failed).toEqual([broken])
    expect(last).toBe(r)
    expect(image[(3 * 8 + 5) * 4]).toBe(5)
  })

  it("gives up when no backend is left", async () => {
    const { r } = fakeRenderer(true)
    const cache = new SourceTileCache(8, 8, 4, memoryTileBacking())
    await cache.writeImage(new Uint8Array(256))
    await expect(
      renderTiled(
        {
          cache,
          settings: createDefaultEditSettings(),
          masks: [],
          grainSeed: 1,
          outputWidth: 8,
          outputHeight: 8,
          tileSize: 8,
          bandHeight: 8,
          haloPx: 0,
          bitDepth: 8,
          maxTextureSize: 4096,
          onBand: async () => undefined,
          recover: async () => null
        },
        r
      )
    ).rejects.toBeInstanceOf(TileRenderError)
  })

  it("splits tiles whose source exceeds the texture limit", async () => {
    const { r, log } = fakeRenderer()
    const cache = new SourceTileCache(W, H, 4, memoryTileBacking())
    await cache.writeImage(new Uint8Array(W * H * 4))
    const image = new Uint8Array(W * H * 4)
    await renderTiled(
      {
        cache,
        settings: createDefaultEditSettings(),
        masks: [],
        grainSeed: 1,
        outputWidth: W,
        outputHeight: H,
        tileSize: 128,
        bandHeight: 77,
        haloPx: 0,
        bitDepth: 8,
        maxTextureSize: 70,
        onBand: async (rows, y) => image.set(rows, y * W * 4),
        recover: async () => r
      },
      r
    )
    expect(log.sizes.every(s => s.split("x").every(n => Number(n) <= 70))).toBe(true)
    expect(image[(50 * W + 200) * 4]).toBe(200)
  })
})
