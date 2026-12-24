/** The packed row average gives exactly what the generic, per-sample one gives. */
import { describe, expect, it } from "bun:test"
import { averageRows, packedRowAverage } from "@/core/color/helpers/area-average.helpers"
import { areaAverageRows } from "@/core/color/helpers"

const lut = Float32Array.from({ length: 65536 }, (_, i) => (i / 65535) ** 2)

describe("packedRowAverage", () => {
  for (const [width, height, colors, ow, oh] of [
    [101, 67, 3, 40, 27],
    [97, 61, 1, 33, 21],
    [30, 20, 3, 29, 19]
  ])
    it(`matches the generic average for ${width} x ${height}, ${colors} channel(s), to ${ow} x ${oh}`, () => {
      const src = Uint16Array.from({ length: width * height * colors }, (_, i) => (i * 40503) & 0xffff)
      const fast = new Float32Array(ow * oh * 3)
      const plain = new Float32Array(ow * oh * 3)
      const steps = [...averageRows(packedRowAverage(src, width, colors, lut, ow), height, ow, oh, fast)]
      const at = (p: number, ch: number) => lut[src[p * colors + (colors === 3 ? ch : 0)]]
      const generic = [...areaAverageRows(at, width, height, ow, oh, plain)]
      expect(steps.length).toBe(height)
      expect(generic.length).toBe(height)
      expect(fast).toEqual(plain)
    })
})
