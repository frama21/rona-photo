/** The uniform blocks the WGSL passes read, by lane, and the half-float decoding of readbacks. */
import { describe, it, expect } from "bun:test"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { adjustUniforms } from "../../../helpers/webgpu-adjust-uniforms.helpers"
import { geometryUniforms } from "../../../helpers/webgpu-geometry-uniforms.helpers"
import { finishUniforms } from "../../../helpers/webgpu-finish-uniforms.helpers"
import { halfToFloat } from "../../../helpers/gpu-codes.helpers"
import { tileUniforms } from "../../../helpers/tile-uniforms.helpers"
import { ADJUST_CURVE_SLOT as SLOT } from "../../../constants/pv2-shaders.constants"

const settings = createDefaultEditSettings()
const lanes = (d: Float32Array, from: number, n: number) => [...d.slice(from, from + n)].map(v => +v.toFixed(4))
const tu = tileUniforms(null, 200, 100, false, 400, 200)

describe("geometryUniforms", () => {
  const cropped = {
    ...settings,
    crop: { ...settings.crop, enabled: true, angle: 90, rect: { x: 0.1, y: 0.2, width: 0.5, height: 0.4 } },
    geometry: { ...settings.geometry, flipH: true, rotate90: 180 as const },
    lensProfile: { ...settings.lensProfile, enabled: false, distortion: 50, caRed: 20 }
  }

  it("applies the crop only when asked", () => {
    const on = geometryUniforms(cropped, true, tu, 1)
    expect(lanes(on, 0, 4)).toEqual([0.1, 0.2, 0.5, 0.4])
    expect(on[4]).toBeCloseTo(Math.PI / 2)
    const off = geometryUniforms(cropped, false, tu, 1)
    expect(lanes(off, 0, 5)).toEqual([0, 0, 1, 1, 0])
  })

  it("feeds zero for a switched-off lens profile and carries flips, quarter turns and source size", () => {
    const d = geometryUniforms(cropped, true, tu, 2)
    expect([d[5], d[7], d[14]]).toEqual([2, 0, 0])
    expect(lanes(d, 8, 2)).toEqual([-1, 1])
    expect(lanes(d, 20, 3)).toEqual([2, 400, 200])
    const lens = geometryUniforms(
      { ...cropped, lensProfile: { ...cropped.lensProfile, enabled: true } },
      true,
      tu,
      2
    )
    expect(lanes(lens, 7, 1)).toEqual([0.5])
  })
})

describe("adjustUniforms", () => {
  it("turns the LUT on only when one is loaded and enabled", () => {
    const enabled = { ...settings, lut: { ...settings.lut, enabled: true } }
    expect(adjustUniforms(null, enabled, true)[13]).toBe(1)
    expect(adjustUniforms(null, enabled, false)[13]).toBe(0)
    expect(adjustUniforms(null, settings, true)[13]).toBe(0)
  })

  it("uploads a tone curve only when the curve is not the identity", () => {
    expect(adjustUniforms(null, settings, false)[SLOT * 4]).toBe(0)
    const curved = {
      ...settings,
      toneCurve: {
        ...settings.toneCurve,
        rgb: [
          [0, 0.5],
          [1, 1]
        ] as [number, number][]
      }
    }
    const d = adjustUniforms(null, curved, false)
    expect(d[SLOT * 4]).toBe(1)
    expect(d[(SLOT + 1) * 4]).toBeGreaterThan(0.4)
  })
})

describe("finishUniforms", () => {
  it("folds output sharpening into the amount at preview scale, and keeps it apart at any other scale", () => {
    const target = { width: 200, height: 100 }
    const plain = finishUniforms(settings, target, 5, tu)
    const folded = finishUniforms(settings, target, 5, tu, 1, 80)
    const apart = finishUniforms(settings, target, 5, tu, 2, 80)
    expect(lanes(plain, 0, 2)).toEqual([0.005, 0.01])
    expect([plain[28], folded[28]]).toEqual([0, 0])
    expect(folded[3] - plain[3]).toBeCloseTo(0.8)
    expect([apart[3], apart[28]]).toEqual([plain[3], Math.fround(0.8)])
    expect([plain[19], plain[20]]).toEqual([5, 2])
  })
})

describe("halfToFloat", () => {
  it.each([
    [0x0000, 0],
    [0x3c00, 1],
    [0xc000, -2],
    [0x0001, 2 ** -24],
    [0x7c00, Infinity],
    [0xfc00, -Infinity]
  ])("decodes %i", (bits, value) => expect(halfToFloat(bits)).toBe(value))

  it("decodes a NaN payload", () => expect(halfToFloat(0x7e00)).toBeNaN())
})
