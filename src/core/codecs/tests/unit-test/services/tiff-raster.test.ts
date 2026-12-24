/** The raw samples of a 16-bit or float TIFF, and which layouts are left to the 8-bit path. */
import "@/test/node-env"
import { describe, it, expect } from "bun:test"
import { tiffNeedsRaster, tiffRaster } from "../../../decode/services/tiff-decoder.service"
import { toHalf } from "../../../../color/helpers"
import { tiffFile } from "../helpers/tiff-builder"

const rgb16 = { width: 2, height: 1, samples: [0, 1, 257, 32768, 65534, 65535] }

describe("tiffRaster", () => {
  it.each([false, true])("keeps every 16-bit value (big-endian: %s)", async bigEndian => {
    const raster = await tiffRaster(tiffFile({ ...rgb16, bigEndian }))
    expect(raster).toMatchObject({ width: 2, height: 1, bits: 16, channels: 3, stride: 6, max: 65535 })
    expect(raster).toMatchObject({ orientation: 1, color: null, inverted: false })
    expect([...raster!.data]).toEqual(rgb16.samples)
  })

  it("reads grey, white-is-zero and the orientation", async () => {
    const spec = { width: 2, height: 1, samples: [5, 9], channels: 1, tags: { 262: 0, 274: 6 } }
    expect(await tiffRaster(tiffFile(spec))).toMatchObject({ channels: 1, inverted: true, orientation: 6 })
    expect(await tiffRaster(tiffFile({ ...spec, tags: { 274: 99 } }))).toMatchObject({ orientation: 1 })
  })

  it.each([false, true])("reads 32-bit floats as linear light (big-endian: %s)", async bigEndian => {
    const raster = await tiffRaster(
      tiffFile({ width: 1, height: 1, samples: [0, 0.5, 2], bits: 32, float: true, bigEndian })
    )
    expect([...raster!.data]).toEqual([0, 0.5, 2])
    expect(raster!.max).toBe(1)
    expect(raster!.color!.curves[0](0.25)).toBe(0.25)
  })

  it("reads 16-bit floats", async () => {
    const samples = [toHalf(0), toHalf(0.5), toHalf(1)]
    const raster = await tiffRaster(tiffFile({ width: 1, height: 1, samples, float: true }))
    expect([...raster!.data]).toEqual([0, 0.5, 1])
  })

  it.each([
    ["8 bits", { bits: 8 as const }],
    ["32-bit integers", { bits: 32 as const }],
    ["a palette", { tags: { 262: 3 } }],
    ["separate planes", { tags: { 284: 2 } }],
    ["a float predictor", { tags: { 317: 3 } }],
    ["differenced floats", { bits: 32 as const, float: true, tags: { 317: 2 } }],
    ["big-endian tiles", { bigEndian: true, tags: { 322: 16 } }],
    ["too few colour samples", { channels: 1, tags: { 262: 2 } }]
  ])("leaves %s to the 8-bit path", async (_why, over) => {
    expect(await tiffRaster(tiffFile({ ...rgb16, ...over }))).toBeNull()
  })
})

describe("an 8-bit TIFF with an orientation or a profile", () => {
  const rotated = { width: 2, height: 1, bits: 8 as const, samples: [10, 20, 30, 40, 50, 60], tags: { 274: 6 } }

  it("is read through the 8-bit expansion, turned", async () => {
    const raster = await tiffRaster(tiffFile(rotated))
    expect(raster).toMatchObject({ bits: 8, channels: 4, orientation: 6, max: 255, color: null })
    expect([...raster!.data]).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
  })

  it("is left alone for a photo imported before orientation was applied", async () => {
    expect(await tiffRaster(tiffFile(rotated), true)).toBeNull()
    expect(await tiffNeedsRaster(tiffFile(rotated), true)).toBe(false)
    expect(await tiffNeedsRaster(tiffFile(rotated))).toBe(true)
  })

  it("keeps the old look of a 16-bit one, at full precision", async () => {
    const deep = tiffFile({ ...rotated, bits: 16, icc: new Uint8Array(200) })
    expect(await tiffRaster(deep, true)).toMatchObject({ bits: 16, orientation: 1, color: null })
    expect(await tiffNeedsRaster(deep, true)).toBe(true)
  })

  it("turns a 16-bit one whose profile or layout is not read here", async () => {
    const odd = tiffFile({ ...rotated, bits: 16, icc: new Uint8Array(200) })
    expect(await tiffRaster(odd)).toMatchObject({ bits: 8, orientation: 6 })
  })
})

describe("tiffNeedsRaster", () => {
  it("looks at the header only, and says no for what it cannot parse", async () => {
    expect(await tiffNeedsRaster(tiffFile(rgb16))).toBe(true)
    expect(await tiffNeedsRaster(tiffFile({ ...rgb16, bits: 8 }))).toBe(false)
    expect(await tiffNeedsRaster(new ArrayBuffer(4))).toBe(false)
  })
})
