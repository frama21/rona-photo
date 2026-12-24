/**
 * Why a photo with more than 8 bits is carried as half floats: a dark 16-bit gradient pushed +3 EV stays smooth, and
 * an 8-bit photo comes out the same through either path.
 */
import { describe, it, expect } from "bun:test"
import { rasterToDisplay } from "../../../../codecs/decode/helpers/raster.helpers"
import type { Raster } from "../../../../codecs/decode/types"
import { displayToRgba8, fromHalf, linearToSrgb, srgbToLinear, toHalf } from "../../../../color/helpers"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { applyAdjustmentsCPU } from "../../../helpers/cpu-renderer.helpers"

const WIDTH = 4096
const EV = 3

/** The exposure step of the ADJUST shader, in floats: to linear, times 2^EV, back to sRGB, into a 16-bit output. */
const exposed = (v: number) => Math.round(Math.min(1, linearToSrgb(srgbToLinear(v) * 2 ** EV)) * 65535)

const raster = (data: Uint8Array | Uint16Array, width: number, max: number): Raster => ({
  width,
  height: 1,
  bits: max > 255 ? 16 : 8,
  channels: 1,
  data,
  stride: width,
  max,
  orientation: 1,
  color: null
})

describe("a 16-bit gradient at +3 EV", () => {
  // The darkest tenth of the range, one code apart.
  const codes = Uint16Array.from({ length: WIDTH }, (_, i) => Math.round((i / (WIDTH - 1)) * 6553))

  it("keeps an order of magnitude more levels than through 8 bits", () => {
    const image = rasterToDisplay(raster(codes, WIDTH, 65535))
    const deep = new Set(Array.from({ length: WIDTH }, (_, i) => exposed(fromHalf(image.data[i * 4]))))
    const flat = new Set(Array.from(codes, c => exposed(Math.round((c / 65535) * 255) / 255)))
    expect(flat.size).toBeLessThanOrEqual(27)
    expect(deep.size).toBeGreaterThan(1500)
  })
})

describe("an 8-bit image", () => {
  const codes = Uint8Array.from({ length: 256 }, (_, i) => i)
  const image = rasterToDisplay(raster(codes, 256, 255))
  const bytes = Uint8ClampedArray.from({ length: 1024 }, (_, i) => (i % 4 === 3 ? 255 : i >> 2))

  it("is the same bytes after the round trip through half floats", () => {
    expect([...displayToRgba8(image)]).toEqual([...bytes])
  })

  it("renders the same adjustments from either source", () => {
    const settings = { ...createDefaultEditSettings(), exposure: 1.5, contrast: 30, shadows: 40 }
    const fromBitmap = applyAdjustmentsCPU({ data: bytes.slice() } as ImageData, settings)
    const fromHalves = applyAdjustmentsCPU({ data: displayToRgba8(image) } as ImageData, settings)
    expect([...fromHalves.data]).toEqual([...fromBitmap.data])
    // The GPU reads the half itself: at the float output it is within a fifth of an 8-bit step of the byte.
    for (let v = 0; v < 256; v++)
      expect(Math.abs(exposed(fromHalf(toHalf(v / 255))) - exposed(v / 255))).toBeLessThan(257 / 5)
  })
})
