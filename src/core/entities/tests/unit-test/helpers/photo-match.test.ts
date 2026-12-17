/** A photo's matched profile (ADR-0032): untrusted input is validated. */
import { describe, it, expect } from "bun:test"
import { hydrateEditSettings } from "../../../edit-settings/helpers/hydrate.helpers"
import { readPhotoMatch } from "../../../edit-settings/helpers/photo-match.helpers"
import { createDefaultEditSettings } from "../../../edit-settings/helpers/defaults.helpers"

const good = {
  curve: { contrast: 1.2, pivot: 0.6, white: 1.2 },
  saturation: 1.05,
  sectors: [{ center: 120, width: 40, hueShift: 3, saturation: 1.1 }]
}

describe("readPhotoMatch", () => {
  it("accepts a valid match and copies it", () => {
    const out = readPhotoMatch(good)
    expect(out).toEqual(good)
    expect(out).not.toBe(good)
  })

  it("rejects anything missing, out of range, non-finite or with too many sectors", () => {
    expect(readPhotoMatch(undefined)).toBeUndefined()
    expect(readPhotoMatch("x")).toBeUndefined()
    expect(readPhotoMatch({ ...good, saturation: 9 })).toBeUndefined()
    expect(readPhotoMatch({ ...good, curve: { ...good.curve, pivot: Number.NaN } })).toBeUndefined()
    expect(
      readPhotoMatch({ ...good, sectors: [good.sectors[0], good.sectors[0], good.sectors[0]] })
    ).toBeUndefined()
    expect(readPhotoMatch({ ...good, sectors: [{ ...good.sectors[0], width: 1e9 }] })).toBeUndefined()
  })
})

describe("hydrateEditSettings", () => {
  it("keeps a valid match through a save and load", () => {
    const stored = JSON.parse(
      JSON.stringify({
        ...createDefaultEditSettings(),
        cameraProfile: { id: "rona-color", amount: 100, match: good }
      })
    )
    expect(hydrateEditSettings(stored).cameraProfile.match).toEqual(good)
  })

  it("drops an invalid one instead of sending it to the GPU", () => {
    const stored = { cameraProfile: { id: "rona-color", amount: 100, match: { ...good, saturation: 1e9 } } }
    expect(hydrateEditSettings(stored).cameraProfile.match).toBeUndefined()
  })

  it("adds no key to a photo without one, so every existing thumbnail signature stays", () => {
    expect(JSON.stringify(hydrateEditSettings({}))).toBe(JSON.stringify(createDefaultEditSettings()))
  })
})
