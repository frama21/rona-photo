/** The CPU path end to end on tiles: a straightened photo fills the whole frame with the right content. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { unstubAllGlobals } from "@/test/globals"
import { renderTiled } from "../../services/tiled-render.service"
import { createTileRenderer } from "../../services/tile-renderer.service"
import { memoryTileBacking, SourceTileCache } from "../../services/source-tile-cache.service"
import { createDefaultEditSettings } from "../../../entities/edit-settings/helpers/defaults.helpers"
import type { TiledRenderJob } from "../../types/tiled-render.types"
import { installFakeCanvas } from "../../../../test/export-fake-canvas"

const W = 240
const H = 160

beforeEach(() => installFakeCanvas())
afterEach(() => unstubAllGlobals())

/** Exports a photo whose left half is red and right half green, straightened by `angle` degrees. */
async function exportStraightened(angle: number) {
  const source = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) source.set(x < W / 2 ? [255, 0, 0, 255] : [0, 255, 0, 255], (y * W + x) * 4)
  const cache = new SourceTileCache(W, H, 4, memoryTileBacking(), async () => undefined)
  await cache.writeImage(source)
  const settings = createDefaultEditSettings()
  settings.geometry.rotate = angle
  const out = new Uint8Array(W * H * 4)
  const renderer = (await createTileRenderer("cpu", { sourceKind: "rgba8", lut: null, aiMaskBitmaps: [] }))!
  await renderTiled(
    {
      cache,
      settings,
      masks: [],
      grainSeed: 1,
      outputWidth: W,
      outputHeight: H,
      tileSize: 64,
      bandHeight: 64,
      haloPx: 0,
      bitDepth: 8,
      maxTextureSize: 4096,
      signal: new AbortController().signal,
      onBand: async (rows, y, count) => void out.set((rows as Uint8Array).subarray(0, W * count * 4), y * W * 4),
      recover: async () => null
    } as TiledRenderJob,
    renderer
  )
  const at = (x: number, y: number) => Array.from(out.subarray((y * W + x) * 4, (y * W + x) * 4 + 4))
  return { out, at }
}

describe("CPU export with geometry", () => {
  it.each([10, -25])("straightens by %s° without a hole, keeping each half on its side", async angle => {
    const { out, at } = await exportStraightened(angle)
    let holes = 0
    for (let i = 0; i < out.length; i += 4) if (out[i + 3] !== 255 || out[i] + out[i + 1] < 200) holes++
    expect(holes).toBe(0)
    expect(at(5, H / 2)).toEqual([255, 0, 0, 255])
    expect(at(W - 6, H / 2)).toEqual([0, 255, 0, 255])
  })
})
