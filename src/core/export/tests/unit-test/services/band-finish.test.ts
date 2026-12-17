import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { unstubAllGlobals } from "@/test/globals"
import { BandFinisher } from "../../../services/band-finish.service"
import { convert8BitRGBAInPlace } from "../../../helpers/color-convert.helpers"
import type { ExportSettings } from "../../../../entities/preset/types/preset.types"
import { installFakeCanvas } from "../../../../../test/export-fake-canvas"

const settings = (enabled: boolean, colorSpace = "srgb") =>
  ({
    colorSpace,
    watermark: { enabled, text: "ab", position: "top-left", scale: 10, opacity: 50 }
  }) as unknown as ExportSettings

/** A black, opaque band of 100 × `rows`. */
function black(Type: Uint8ArrayConstructor | Uint16ArrayConstructor, rows: number, max: number) {
  const px = new Type(100 * rows * 4)
  for (let i = 3; i < px.length; i += 4) px[i] = max
  return px
}

beforeEach(installFakeCanvas)
afterEach(() => unstubAllGlobals())

describe("BandFinisher", () => {
  // Font 12 px, so the pad is 10: the block covers x 10..22, y 10..22 of the whole 100 × 40 image.
  it.each([
    [Uint8Array, 255],
    [Uint16Array, 65535]
  ] as const)("blends the watermark at full-image coordinates across a band boundary (%s)", async (Type, max) => {
    const finisher = new BandFinisher(100, 40, settings(true), null)
    const first = black(Type, 16, max)
    const second = black(Type, 24, max)
    await finisher.finish(first, 0, 16)
    await finisher.finish(second, 16, 24)
    const red = (band: Uint8Array | Uint16Array, x: number, y: number) => band[(y * 100 + x) * 4]
    const alpha = Math.round(0.5 * 255) / 255
    expect(red(first, 10, 9)).toBe(0)
    expect(red(first, 10, 10)).toBe(Math.round(max * alpha))
    expect(red(second, 10, 5)).toBe(Math.round(max * alpha)) // row 21
    expect(red(second, 10, 6)).toBe(0) // row 22
    expect(first[(10 * 100 + 10) * 4 + 3]).toBe(max)
    finisher.dispose()
  })

  it("leaves pixels alone without a watermark, and converts to the output colour space", async () => {
    const rows = new Uint8Array([255, 0, 0, 255])
    await new BandFinisher(1, 1, settings(false), null).finish(rows, 0, 1)
    expect(Array.from(rows)).toEqual([255, 0, 0, 255])
    const expected = new Uint8ClampedArray(rows)
    convert8BitRGBAInPlace(expected, "display-p3")
    await new BandFinisher(1, 1, settings(false, "display-p3"), null).finish(rows, 0, 1)
    expect(Array.from(rows)).toEqual(Array.from(expected))
    expect(rows[0]).toBeLessThan(255)
  })
})
