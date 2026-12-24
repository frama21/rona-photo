/** From a decoder's samples to half floats: orientation, colour, averaging. */
import { describe, it, expect } from "bun:test"
import {
  mayBeHighBitHeif,
  rasterFormat,
  rasterReader,
  rasterToDisplay
} from "../../../decode/helpers/raster.helpers"
import type { Raster } from "../../../decode/types"
import { displayToRgba8, namedColorTransform } from "../../../../color/helpers"

const grey = (over: Partial<Raster> = {}): Raster => ({
  width: 3,
  height: 2,
  bits: 8,
  channels: 1,
  data: new Uint8Array([0, 1, 2, 3, 4, 5]),
  stride: 3,
  max: 255,
  orientation: 1,
  color: null,
  ...over
})

/** The codes of a raster read back in display order, row by row. */
function codes(raster: Raster): number[][] {
  const reader = rasterReader(raster)
  const row = new Float32Array(reader.width * 3)
  return Array.from({ length: reader.height }, (_, y) => {
    reader.row(y, row)
    return Array.from({ length: reader.width }, (_, x) => Math.round(row[x * 3] * 255))
  })
}

describe("rasterReader", () => {
  it.each([
    [
      1,
      [
        [0, 1, 2],
        [3, 4, 5]
      ]
    ],
    [
      2,
      [
        [2, 1, 0],
        [5, 4, 3]
      ]
    ],
    [
      3,
      [
        [5, 4, 3],
        [2, 1, 0]
      ]
    ],
    [
      4,
      [
        [3, 4, 5],
        [0, 1, 2]
      ]
    ],
    [
      5,
      [
        [0, 3],
        [1, 4],
        [2, 5]
      ]
    ],
    [
      6,
      [
        [3, 0],
        [4, 1],
        [5, 2]
      ]
    ],
    [
      7,
      [
        [5, 2],
        [4, 1],
        [3, 0]
      ]
    ],
    [
      8,
      [
        [2, 5],
        [1, 4],
        [0, 3]
      ]
    ]
  ])("applies EXIF orientation %i", (orientation, expected) => {
    expect(codes(grey({ orientation }))).toEqual(expected)
  })

  it("steps over padding at the end of each row and inverts white-is-zero", () => {
    const padded = grey({ data: new Uint8Array([0, 1, 2, 99, 3, 4, 5, 99]), stride: 4 })
    expect(codes(padded)).toEqual(codes(grey()))
    expect(codes(grey({ inverted: true }))[0]).toEqual([255, 254, 253])
  })

  it("converts wide-gamut colour, for integer and float samples", () => {
    const color = namedColorTransform("p3", "srgb")
    const pixel = { width: 1, height: 1, channels: 3, stride: 3, color }
    const ints = rasterToDisplay(grey({ ...pixel, data: new Uint8Array([200, 100, 50]) }))
    const floats = rasterToDisplay(
      grey({ ...pixel, data: new Float32Array([200 / 255, 100 / 255, 50 / 255]), max: 1 })
    )
    expect([...displayToRgba8(floats)]).toEqual([...displayToRgba8(ints)])
    // P3 red is more saturated than sRGB red.
    expect(displayToRgba8(ints)[0]).toBeGreaterThan(200)
    expect(displayToRgba8(ints)[1]).toBeLessThan(100)
  })

  it("reads a sample that is not a number as black", () => {
    expect(codes(grey({ data: new Float32Array([NaN, 0, 0, 0, 0, 0]), max: 1 }))[0]).toEqual([0, 0, 0])
  })
})

describe("rasterToDisplay", () => {
  it("averages areas down to the size asked for, never up", () => {
    const small = rasterToDisplay(
      grey({ width: 4, stride: 4, data: new Uint8Array([0, 20, 40, 60, 0, 20, 40, 60]) }),
      2
    )
    expect([small.width, small.height]).toEqual([2, 1])
    expect([displayToRgba8(small)[0], displayToRgba8(small)[4]]).toEqual([10, 50])
    expect(rasterToDisplay(grey(), 100)).toMatchObject({ width: 3, height: 2 })
  })
})

describe("alpha", () => {
  const two = (over: Partial<Raster>) => grey({ width: 2, height: 1, alpha: "straight", ...over })
  const colours = (raster: Raster, maxDim?: number) =>
    [...displayToRgba8(rasterToDisplay(raster, maxDim))].filter((_, i) => i % 4 !== 3)

  it("is composited over black, as every view of a transparent photo shows it", () => {
    const data = new Uint8Array([200, 100, 50, 128, 200, 100, 50, 0])
    const image = rasterToDisplay(two({ channels: 4, stride: 8, data }))
    expect([...displayToRgba8(image)]).toEqual([100, 50, 25, 255, 0, 0, 0, 255])
  })

  it("is taken out of premultiplied samples before the colour conversion", () => {
    const pixels = { channels: 4, stride: 8, alpha: "premultiplied" as const }
    const data = new Uint8Array([100, 50, 25, 128, 0, 0, 0, 0])
    expect(colours(two({ ...pixels, data }))).toEqual([100, 50, 25, 0, 0, 0])
    const floats = two({ ...pixels, data: Float32Array.from(data, v => v / 255), max: 1 })
    expect(colours(floats)).toEqual([100, 50, 25, 0, 0, 0])
    const wide = two({ ...pixels, data, color: namedColorTransform("p3", "srgb") })
    expect(colours(wide)[0]).toBeGreaterThan(100)
  })

  it("weighs colour by alpha when averaging", () => {
    // An opaque dark pixel next to a transparent bright one: the bright colour must not leak in.
    const data = new Uint8Array([40, 40, 40, 255, 250, 250, 250, 0])
    expect(colours(two({ channels: 4, stride: 8, data }), 1)).toEqual([20, 20, 20])
  })

  it("is the second channel of a grey file", () => {
    const data = new Uint8Array([200, 255, 60, 51])
    expect(colours(two({ channels: 2, stride: 4, data }))).toEqual([200, 200, 200, 12, 12, 12])
  })
})

/** An "hvcC" box whose record says `minus8` for the luma depth. */
const hvcC = (minus8: number) => {
  const bytes = new Uint8Array(40)
  bytes.set([0x68, 0x76, 0x63, 0x43], 4)
  bytes[25] = 0xf8 | minus8
  return bytes
}

describe("format sniffing", () => {
  it("names the decoder of an extension", () => {
    expect(["a.TIF", "a.hif", "a.jxl", "a.j2c", "a.jpg", "a.jfif"].map(rasterFormat)).toEqual([
      "tiff",
      "heif",
      "jxl",
      "jp2",
      null,
      null
    ])
  })

  it("skips only a HEIF whose every HEVC image is 8-bit", () => {
    expect(mayBeHighBitHeif(hvcC(0))).toBe(false)
    expect(mayBeHighBitHeif(hvcC(2))).toBe(true)
    expect(mayBeHighBitHeif(new Uint8Array(64).fill(0x68))).toBe(true)
  })
})
