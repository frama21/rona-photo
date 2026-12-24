/** The allocation-free block error against the reference rendering, block by block. */
import { describe, expect, it } from "bun:test"
import { deltaE2000, srgbToLab } from "../../../helpers/delta-e.helpers"
import { RONA_COLOR } from "../../../profiles/constants/camera-profiles.constants"
import { cameraProfileFor, finishPv2 } from "../../../profiles/helpers/camera-profile.helpers"
import { createBlockError } from "../../../profiles/helpers/photo-error.helpers"
import type { PhotoMatch } from "../../../../entities/edit-settings/types/edit-settings.types"

/** In and out of gamut, black, negative and bright. */
const COLOURS = [
  [0.2, 0.3, 0.4],
  [0, 0, 0],
  [-0.2, 0.5, 0.1],
  [1.5, -0.1, -0.1],
  [-1, -1, -1],
  [3, 2.5, 0.01],
  [0.001, 0.9, 0.02],
  [0.02, 0.01, 0.8]
]

const MATCH: PhotoMatch = {
  curve: { contrast: 1.6, pivot: 0.45, white: 1.3 },
  saturation: 1.8,
  sectors: [
    { center: 10, width: 60, hueShift: 30, saturation: 1.6 },
    { center: 230, width: 30, hueShift: -20, saturation: 0.5 }
  ]
}

describe("createBlockError", () => {
  const work = Float64Array.from(COLOURS.flat())
  const target = COLOURS.map((_, i) => srgbToLab(i * 30, 255 - i * 20, 128))

  it("is exactly the mean ΔE2000 of finishPv2's rendering, bundled and matched", () => {
    for (const match of [undefined, MATCH, { ...MATCH, sectors: [] }])
      for (let k = 0; k < COLOURS.length; k++) {
        const o = finishPv2(COLOURS[k] as [number, number, number], cameraProfileFor(RONA_COLOR.id, match), 1)
        const want = deltaE2000(srgbToLab(o[0] * 255, o[1] * 255, o[2] * 255), target[k])
        expect(createBlockError([k], work, target)(match)).toBe(want)
      }
  })

  it("is zero over no blocks", () => {
    expect(createBlockError([], work, target)(undefined)).toBe(0)
  })
})
