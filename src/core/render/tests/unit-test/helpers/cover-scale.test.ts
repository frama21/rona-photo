import { describe, expect, it } from "bun:test"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { outputToSourceUV } from "../../../../export/helpers/tile-geometry.helpers"
import { coverScale, withCoverScale } from "../../../helpers/cover-scale.helpers"

const ASPECT = 3 / 2

/**
 * Whether the whole output frame reads from inside the photo.
 * @param settings - The develop settings.
 * @returns True when no border point falls outside.
 */
function frameInside(settings: ReturnType<typeof createDefaultEditSettings>): boolean {
  for (let i = 0; i <= 20; i++) {
    const t = i / 20
    for (const [u, v] of [
      [t, 0],
      [t, 1],
      [0, t],
      [1, t]
    ]) {
      const [x, y] = outputToSourceUV(u, v, settings, ASPECT, false)[0]
      if (x < -1e-3 || x > 1 + 1e-3 || y < -1e-3 || y > 1 + 1e-3) return false
    }
  }
  return true
}

describe("coverScale", () => {
  it("leaves an untouched photo alone", () => {
    expect(coverScale(createDefaultEditSettings(), ASPECT, true)).toBe(1)
  })

  it("zooms a straightened photo until no black corner is left", () => {
    const s = createDefaultEditSettings()
    s.geometry.rotate = 8
    expect(frameInside(s)).toBe(false)
    expect(coverScale(s, ASPECT, true)).toBeGreaterThan(1)
    expect(frameInside(withCoverScale(s, ASPECT, true))).toBe(true)
  })

  it("covers a keystone correction and a crop's own straighten angle too", () => {
    const k = createDefaultEditSettings()
    k.geometry.vertical = 30
    k.geometry.horizontal = -15
    expect(frameInside(withCoverScale(k, ASPECT, true))).toBe(true)

    const c = createDefaultEditSettings()
    c.crop.enabled = true
    c.crop.angle = 12
    c.crop.rect = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 }
    expect(frameInside(withCoverScale(c, ASPECT, true))).toBe(true)
  })

  it("does not zoom for a crop angle while the crop tool shows the whole photo", () => {
    const c = createDefaultEditSettings()
    c.crop.enabled = true
    c.crop.angle = 12
    expect(coverScale(c, ASPECT, false)).toBe(1)
  })

  it("is off when Constrain to image is off", () => {
    const s = createDefaultEditSettings()
    s.geometry.rotate = 8
    s.crop.constrainToImage = false
    expect(coverScale(s, ASPECT, true)).toBe(1)
  })
})
