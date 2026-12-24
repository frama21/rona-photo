/** A file with more than 8 bits decoded into the export's half-float cache, and how `decodeIntoCache` picks it. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { installFakeCanvas, fakeBitmap } from "../../../../../test/export-fake-canvas"

const decodeRaster = vi.fn()
await mockModule("@/core/codecs/decode/services/raster-decode.service", () => ({
  decodeRaster: (...a: unknown[]) => decodeRaster(...a)
}))
const decodeImageFile = vi.fn()
await mockModule("@/core/codecs/decode/services/decode-image.service", () => ({ decodeImageFile }))

import { fromHalf } from "../../../../color/helpers"
import { SOURCE_TILE } from "../../../constants/export-profile.constants"
import { decodeIntoCache } from "../../../services/source-decode.service"

const height = SOURCE_TILE + 1
const raster = (over: object = {}) => ({
  raster: {
    width: 1,
    height,
    bits: 16,
    channels: 1,
    data: Uint16Array.from({ length: height }, (_, i) => i * 60),
    stride: 1,
    max: 65535,
    orientation: 1,
    color: null,
    ...over
  }
})
const job = {
  jobId: "j",
  imageId: "i",
  source: new Blob(["x"]),
  sourceName: "a.tif",
  sourceFormat: "image" as const
}
const decode = () => decodeIntoCache(job, 1 << 28)

beforeEach(() => {
  installFakeCanvas()
  stubGlobal("navigator", {}) // no OPFS
  stubGlobal("indexedDB", undefined) // the cache lives in memory
  vi.resetAllMocks()
  decodeImageFile.mockResolvedValue({ bitmap: fakeBitmap(2, 2) })
})
afterEach(() => unstubAllGlobals())

describe("decodeIntoCache: more than 8 bits", () => {
  it("writes half floats strip by strip", async () => {
    decodeRaster.mockResolvedValue(raster())
    const out = await decode()
    expect(out).toMatchObject({ kind: "display", fromEmbeddedPreview: false })
    expect([out.cache.width, out.cache.height, out.cache.bytesPerPixel]).toEqual([1, height, 8])
    const bytes = await out.cache.readRegion({ x: 0, y: SOURCE_TILE, width: 1, height: 1 })
    const half = new Uint16Array(bytes.slice().buffer)
    expect(fromHalf(half[0])).toBeCloseTo((SOURCE_TILE * 60) / 65535, 3)
    expect(fromHalf(half[3])).toBe(1)
    expect(decodeImageFile).not.toHaveBeenCalled()
  })

  it("writes an 8-bit file as bytes, without decoding it a second time", async () => {
    const data = Uint8Array.from({ length: height }, (_, i) => i % 251)
    decodeRaster.mockResolvedValue(raster({ bits: 8, max: 255, data }))
    const out = await decode()
    expect(out).toMatchObject({ kind: "rgba8", fromEmbeddedPreview: false })
    expect(out.cache.bytesPerPixel).toBe(4)
    const bytes = await out.cache.readRegion({ x: 0, y: SOURCE_TILE - 1, width: 1, height: 2 })
    const [a, b] = [(SOURCE_TILE - 1) % 251, SOURCE_TILE % 251]
    expect([...bytes]).toEqual([a, a, a, 255, b, b, b, 255])
    expect(decodeImageFile).not.toHaveBeenCalled()
  })

  it.each([
    ["an unknown colour space", () => decodeRaster.mockResolvedValue(raster({ color: undefined }))],
    ["nothing to add", () => decodeRaster.mockResolvedValue(null)],
    ["a decoder that fails", () => decodeRaster.mockRejectedValue(new Error("bad"))]
  ])("leaves %s to the 8-bit path", async (_why, arrange) => {
    arrange()
    expect((await decode()).kind).toBe("rgba8")
  })

  it("drops the cache when writing it fails", async () => {
    decodeRaster.mockResolvedValue(raster({ data: null }))
    await expect(decode()).rejects.toThrow()
  })
})
