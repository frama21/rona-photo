import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { unstubAllGlobals } from "@/test/globals"
import { bakeRetouchIntoCache } from "../../../services/retouch-bake.service"
import { memoryTileBacking, SourceTileCache } from "../../../services/source-tile-cache.service"
import { applyRetouchLinear } from "../../../../render/helpers/retouch-linear.helpers"
import type { RetouchSpot } from "../../../../entities/edit-settings/types/edit-settings.types"
import { installFakeCanvas } from "../../../../../test/export-fake-canvas"

const spot = (over: Partial<RetouchSpot>) =>
  ({
    id: "s",
    srcX: 0.25,
    srcY: 0.25,
    dstX: 0.5,
    dstY: 0.5,
    radius: 0.1,
    feather: 0,
    opacity: 100,
    ...over
  }) as RetouchSpot

const full = { x: 0, y: 0, width: 40, height: 40 }

beforeEach(installFakeCanvas)
afterEach(() => unstubAllGlobals())

describe("bakeRetouchIntoCache", () => {
  it("corrects a red eye in an 8-bit cache, only around the spot", async () => {
    const cache = new SourceTileCache(40, 40, 4, memoryTileBacking())
    const px = new Uint8Array(40 * 40 * 4)
    for (let i = 0; i < px.length; i += 4) px.set([220, 20, 20, 255], i)
    await cache.writeImage(px)
    await bakeRetouchIntoCache(cache, [spot({ mode: "redeye" })])
    const got = await cache.readRegion(full)
    expect(got[(20 * 40 + 20) * 4]).toBeLessThan(100)
    expect(Array.from(got.subarray(0, 4))).toEqual([220, 20, 20, 255])
  })

  it("bakes a half-float cache exactly like the whole-image bake, spot after spot", async () => {
    const color = {
      camToSrgb: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      asShotKelvin: 5500,
      asShotTint: 0,
      baselineExposure: 0
    } as never
    const data = new Uint16Array(40 * 40 * 4)
    for (let i = 0; i < data.length; i++) data[i] = 0x3000 + (i % 1024)
    const spots = [spot({ mode: "clone" }), spot({ mode: "clone", srcX: 0.5, srcY: 0.5, dstX: 0.75, dstY: 0.75 })]
    const whole = applyRetouchLinear({ kind: "linear", width: 40, height: 40, data: data.slice(), color }, spots)
    const cache = new SourceTileCache(40, 40, 8, memoryTileBacking())
    await cache.writeImage(new Uint8Array(data.slice().buffer))
    await bakeRetouchIntoCache(cache, spots, color)
    const got = await cache.readRegion(full)
    expect(Array.from(new Uint16Array(got.slice().buffer))).toEqual(Array.from(whole.data))
    expect(Array.from(whole.data)).not.toEqual(Array.from(data))
  })

  it("bakes a display cache (half floats, no camera colour)", async () => {
    const data = new Uint16Array(40 * 40 * 4)
    for (let i = 0; i < data.length; i++) data[i] = 0x3000 + (i % 1024)
    const spots = [spot({ mode: "clone" })]
    const whole = applyRetouchLinear({ kind: "display", width: 40, height: 40, data: data.slice() }, spots)
    const cache = new SourceTileCache(40, 40, 8, memoryTileBacking())
    await cache.writeImage(new Uint8Array(data.slice().buffer))
    await bakeRetouchIntoCache(cache, spots)
    const got = await cache.readRegion(full)
    expect(Array.from(new Uint16Array(got.slice().buffer))).toEqual(Array.from(whole.data))
    expect(Array.from(whole.data)).not.toEqual(Array.from(data))
  })

  it("skips a spot that lies outside the photo", async () => {
    const cache = new SourceTileCache(40, 40, 4, memoryTileBacking())
    const write = vi.spyOn(cache, "writeRegion")
    await bakeRetouchIntoCache(cache, [spot({ mode: "redeye", dstX: 3, dstY: 3 })])
    expect(write).not.toHaveBeenCalled()
  })
})
