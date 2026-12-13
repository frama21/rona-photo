import { describe, it, expect } from "vitest"
import { matchedExposure, meteredBrightness } from "@/shared/entities/helpers/exposure-match.helpers"
import type { ExifData } from "@/shared/entities/image-record"

/** A correctly exposed frame to vary one setting at a time against. */
const BASE: ExifData = { shutter: 1 / 125, aperture: 4, iso: 100 }

describe("meteredBrightness", () => {
  it("gains a stop when the shutter is doubled", () => {
    // A true doubling — the nominal 1/60 next to 1/125 is 1.06 stops, not 1.
    const slower = meteredBrightness({ ...BASE, shutter: 2 / 125 })!
    expect(slower - meteredBrightness(BASE)!).toBeCloseTo(1, 6)
  })

  it("gains a stop when ISO is doubled", () => {
    const faster = meteredBrightness({ ...BASE, iso: 200 })!
    expect(faster - meteredBrightness(BASE)!).toBeCloseTo(1, 6)
  })

  it("loses a stop when the aperture closes by one full f-stop", () => {
    const stoppedDown = meteredBrightness({ ...BASE, aperture: 5.6 })!
    expect(stoppedDown - meteredBrightness(BASE)!).toBeCloseTo(-1, 1)
  })

  it("returns null unless shutter, aperture and ISO are all usable", () => {
    expect(meteredBrightness({})).toBeNull()
    expect(meteredBrightness({ shutter: 1 / 125, aperture: 4 })).toBeNull()
    expect(meteredBrightness({ ...BASE, iso: 0 })).toBeNull()
    expect(meteredBrightness({ ...BASE, aperture: -1 })).toBeNull()
  })
})

describe("matchedExposure", () => {
  it("leaves an identically shot photo at the source exposure", () => {
    expect(matchedExposure({ exif: BASE, exposure: 0.75 }, { exif: { ...BASE } })).toBeCloseTo(0.75, 6)
  })

  it("brightens a target that was shot a stop darker", () => {
    // Target stopped down to f/5.6: one stop less light, so lift it one stop.
    const result = matchedExposure({ exif: BASE, exposure: 0 }, { exif: { ...BASE, aperture: 5.6 } })
    expect(result).toBeCloseTo(1, 1)
  })

  it("darkens a target that was shot a stop brighter", () => {
    const result = matchedExposure({ exif: BASE, exposure: 0 }, { exif: { ...BASE, iso: 200 } })
    expect(result).toBeCloseTo(-1, 6)
  })

  it("carries the source's own exposure into the offset", () => {
    const result = matchedExposure({ exif: BASE, exposure: 1 }, { exif: { ...BASE, iso: 200 } })
    expect(result).toBeCloseTo(0, 6)
  })

  it("clamps to the slider range instead of lying about the render", () => {
    // 15s at ISO 6400 vs 1/8000 at ISO 100 is far more than ten stops apart.
    const wild = matchedExposure(
      { exif: { shutter: 15, aperture: 2, iso: 6400 }, exposure: 0 },
      { exif: { shutter: 1 / 8000, aperture: 16, iso: 100 } }
    )
    expect(wild).toBe(5)
  })

  it("returns null when either photo cannot be metered", () => {
    expect(matchedExposure({ exif: {}, exposure: 0 }, { exif: BASE })).toBeNull()
    expect(matchedExposure({ exif: BASE, exposure: 0 }, { exif: {} })).toBeNull()
  })
})
