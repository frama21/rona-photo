import { describe, it, expect } from "vitest"
import { applyRetouchLinear } from "../../render/helpers/retouch-linear.helpers"
import { isLinearImage, newAdjustUniformBlock, pv2AdjustInputs } from "../../render/helpers/pv2-input.helpers"
import { fromHalf, toHalf } from "../../color/helpers/raw-transfer.helpers"
import { IDENTITY_MAT3, REC2020_TO_SRGB } from "../../color/constants/raw-color.constants"
import type { LinearImage } from "../../color/types/raw-color.types"
import { RONA_COLOR } from "../../color/profiles/constants/camera-profiles.constants"
import { createDefaultEditSettings, type RetouchSpot } from "@/shared/entities/edit-settings"

/** A 40×40 linear image: left half 0.1, right half 2.0 (above display white). */
function halves(): LinearImage {
  const data = new Uint16Array(40 * 40 * 4)
  for (let y = 0; y < 40; y++)
    for (let x = 0; x < 40; x++) {
      const v = x < 20 ? 0.1 : 2
      data.set([toHalf(v), toHalf(v), toHalf(v), toHalf(1)], (y * 40 + x) * 4)
    }
  return {
    kind: "linear",
    width: 40,
    height: 40,
    data,
    color: { camToSrgb: IDENTITY_MAT3, asShotKelvin: 5500, asShotTint: 0, baselineExposure: 0 }
  }
}

const at = (img: LinearImage, x: number, y: number) => fromHalf(img.data[(y * img.width + x) * 4])

const spot = (mode: RetouchSpot["mode"]): RetouchSpot => ({
  id: "s",
  mode,
  srcX: 30 / 40,
  srcY: 0.5,
  dstX: 10 / 40,
  dstY: 0.5,
  radius: 4 / 40,
  feather: 0,
  opacity: 100
})

describe("applyRetouchLinear", () => {
  it("returns the input untouched when there are no spots", () => {
    const img = halves()
    expect(applyRetouchLinear(img, [])).toBe(img)
  })

  it("clones with float headroom and leaves the input unchanged", () => {
    const img = halves()
    const out = applyRetouchLinear(img, [spot("clone")])
    expect(at(out, 10, 20)).toBeCloseTo(2, 2) // above 1.0 survives: no 8-bit clip
    expect(at(out, 2, 2)).toBeCloseTo(0.1, 3) // outside the spot
    expect(at(img, 10, 20)).toBeCloseTo(0.1, 3)
  })

  it("heals toward the destination's level", () => {
    const out = applyRetouchLinear(halves(), [spot("heal")])
    const v = at(out, 10, 20)
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThan(1)
  })

  it("red-eye never throws and leaves a grey image alone", () => {
    const img = halves()
    const out = applyRetouchLinear(img, [spot("redeye")])
    expect(at(out, 10, 20)).toBeCloseTo(0.1, 3)
  })
})

describe("PV2 renderer inputs", () => {
  it("recognises linear images only", () => {
    expect(isLinearImage(halves())).toBe(true)
    expect(isLinearImage({ width: 1, height: 1 })).toBe(false)
    expect(isLinearImage(null)).toBe(false)
  })

  it("is the identity for a display-referred source", () => {
    expect(pv2AdjustInputs(null)).toEqual({
      linear: 0,
      camToWork: IDENTITY_MAT3,
      workToOut: IDENTITY_MAT3,
      exposureOffset: 0
    })
  })

  it("packs the WGSL block: mode at d[4].y, matrix rows at d[17..22]", () => {
    const color = { camToSrgb: IDENTITY_MAT3, asShotKelvin: 4000, asShotTint: 0, baselineExposure: 1 }
    const { d, exposureOffset } = newAdjustUniformBlock(color, createDefaultEditSettings())
    expect(d).toHaveLength(95 * 4) // 30 base slots + the tone curve (d[30], 64 samples; ADR-0052)
    expect(d[23 * 4]).toBeCloseTo(RONA_COLOR.curve!.contrast, 5)
    expect(d[17]).toBe(1)
    expect(exposureOffset).toBe(1)
    expect(Array.from(d.slice(80, 83))).toEqual(Array.from(new Float32Array(REC2020_TO_SRGB.slice(0, 3))))
    expect(newAdjustUniformBlock(null, createDefaultEditSettings()).d[17]).toBe(0)
  })
})
