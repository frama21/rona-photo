import { describe, it, expect } from "bun:test"
import { createDefaultEditSettings } from "../../edit-settings/helpers/defaults.helpers"
import { hydrateEditSettings } from "../../edit-settings/helpers/hydrate.helpers"
import { hydrateProcessVersion, isPv2Raw } from "../../image-record/helpers/process-version.helpers"
import { renderSignature } from "../../image-record/services/render-signature.service"
import { RAW_PROCESS_VERSION } from "../../image-record/constants/process-version.constants"
import type { ImageRecord } from "../../image-record/types"
import { cameraProfileFromCrs, pv2WhiteBalanceFromCrs } from "../../xmp/helpers/white-balance.helpers"
import { editSettingsToXmpString } from "../../xmp/helpers/write.helpers"
import { parseXmpString } from "../../xmp/helpers/read.helpers"

function makeImage(overrides: Partial<ImageRecord> = {}): ImageRecord {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    fileName: "IMG_0001.CR2",
    relativePath: "IMG_0001.CR2",
    fileSize: 1024,
    mimeType: "image/x-canon-cr2",
    dimensions: { width: 5184, height: 3456 },
    captureDate: "2026-01-01T00:00:00.000Z",
    importDate: "2026-01-02T00:00:00.000Z",
    exif: {},
    rating: 0,
    colorLabel: "none",
    flag: "none",
    keywords: [],
    metadata: {},
    editSettings: createDefaultEditSettings(),
    masks: [],
    snapshots: [],
    history: [],
    historyIndex: -1,
    phash: "0000000000000000",
    isRaw: true,
    unsupported: false,
    missing: false,
    processed: false,
    ...overrides
  }
}

describe("hydrateProcessVersion (load guard + migration)", () => {
  it("moves a camera RAW without a process version to PV2", () => {
    expect(hydrateProcessVersion(makeImage()).processVersion).toBe(RAW_PROCESS_VERSION)
  })

  it("leaves non-RAW and AI-enhanced .DNG records display-referred", () => {
    expect(hydrateProcessVersion(makeImage({ isRaw: false })).processVersion).toBeUndefined()
    const enhanced = makeImage({
      enhanced: { type: "denoise", strength: 50, sourceId: "x", at: "2026-01-01T00:00:00.000Z" }
    })
    expect(isPv2Raw(hydrateProcessVersion(enhanced))).toBe(false)
  })

  it("drops unknown process versions and malformed as-shot data", () => {
    const bad = hydrateProcessVersion(makeImage({ isRaw: false, processVersion: 7 as never }))
    expect(bad.processVersion).toBeUndefined()
    for (const asShot of [
      { kelvin: NaN, tint: 0 },
      { kelvin: 5000, tint: 900 },
      "x",
      null,
      { kelvin: "5000", tint: 0 }
    ]) {
      expect(hydrateProcessVersion(makeImage({ asShot: asShot as never })).asShot).toBeUndefined()
    }
    expect(hydrateProcessVersion(makeImage({ asShot: { kelvin: 3900, tint: -25 } })).asShot).toEqual({
      kelvin: 3900,
      tint: -25
    })
  })

  it("does not mutate the stored record", () => {
    const stored = makeImage()
    hydrateProcessVersion(stored)
    expect(stored.processVersion).toBeUndefined()
  })
})

describe("render signature", () => {
  it("is unchanged for non-RAW photos and changes for PV2 RAWs", () => {
    const jpeg = makeImage({ isRaw: false, processed: true })
    expect(renderSignature(jpeg)).toBe(renderSignature({ ...jpeg }))
    const legacyRaw = makeImage()
    expect(renderSignature(hydrateProcessVersion(legacyRaw))).not.toBe(renderSignature(legacyRaw))
  })
})

describe("PV2 white balance in XMP", () => {
  const asShot = { kelvin: 3900, tint: -25 }

  it("writes As Shot with the file's own Kelvin/tint and the process version", () => {
    const xmp = editSettingsToXmpString(makeImage({ processVersion: 2, asShot }))
    expect(xmp).toContain('crs:Temperature="3900"')
    expect(xmp).toContain('crs:Tint="-25"')
    expect(xmp).toContain('crs:WhiteBalance="As Shot"')
    expect(xmp).toContain('crs:ProcessVersion="11.0"')
  })

  it("writes Custom with the shifted Kelvin after an edit, and never duplicates keys from xmpExtra", () => {
    const settings = createDefaultEditSettings()
    settings.temp = 6500
    settings.tint = 10
    const xmp = editSettingsToXmpString(
      makeImage({
        processVersion: 2,
        asShot,
        editSettings: settings,
        xmpExtra: { WhiteBalance: "Daylight", ProcessVersion: "6.7" }
      })
    )
    expect(xmp).toContain('crs:WhiteBalance="Custom"')
    expect(xmp).toContain('crs:Tint="-15"')
    expect(xmp.match(/crs:WhiteBalance=/g)).toHaveLength(1)
    expect(xmp.match(/crs:ProcessVersion=/g)).toHaveLength(1)
    const k = Number(/crs:Temperature="(\d+)"/.exec(xmp)![1])
    expect(k).toBeGreaterThan(3900)
  })

  it("round-trips through a camera-raw sidecar", () => {
    const settings = createDefaultEditSettings()
    settings.temp = 7000
    settings.tint = -20
    const parsed = parseXmpString(
      editSettingsToXmpString(makeImage({ processVersion: 2, asShot, editSettings: settings }))
    )
    const back = pv2WhiteBalanceFromCrs(parsed.settings, parsed.unmapped?.["WhiteBalance"], asShot)
    expect(back.temp).toBeCloseTo(7000, -2)
    expect(back.tint).toBe(-20)
  })

  it("maps XMP As Shot to the neutral stored values", () => {
    expect(pv2WhiteBalanceFromCrs({ temp: 5150, tint: 3 }, "As Shot", asShot)).toEqual({ temp: 5500, tint: 0 })
  })

  it("keeps non-RAW XMP free of the PV2 keys", () => {
    const xmp = editSettingsToXmpString(makeImage({ isRaw: false }))
    expect(xmp).not.toContain("crs:WhiteBalance")
    expect(xmp).not.toContain("crs:ProcessVersion")
    expect(xmp).toContain('crs:Temperature="5500"')
  })
})

describe("camera profile in XMP", () => {
  it("writes the PV2 profile name and never duplicates an imported one", () => {
    const settings = createDefaultEditSettings()
    settings.cameraProfile = { id: "rona-neutral", amount: 100 }
    const xmp = editSettingsToXmpString(
      makeImage({
        processVersion: 2,
        asShot: { kelvin: 4000, tint: 0 },
        editSettings: settings,
        xmpExtra: { CameraProfile: "Adobe Color" }
      })
    )
    expect(xmp).toContain('crs:CameraProfile="RONA Neutral"')
    expect(xmp.match(/crs:CameraProfile=/g)).toHaveLength(1)
  })

  it("reads RONA names and camera-raw aliases, ignores unknown ones", () => {
    expect(cameraProfileFromCrs("RONA Linear")).toBe("linear")
    expect(cameraProfileFromCrs("Adobe Neutral")).toBe("rona-neutral")
    expect(cameraProfileFromCrs("Camera Faithful")).toBeUndefined()
    expect(cameraProfileFromCrs(undefined)).toBeUndefined()
  })

  it("leaves non-RAW XMP untouched", () => {
    expect(editSettingsToXmpString(makeImage({ isRaw: false }))).not.toContain("crs:CameraProfile")
  })
})

describe("cameraProfile setting", () => {
  it("hydrates to RONA Color and guards id and amount", () => {
    expect(hydrateEditSettings({}).cameraProfile).toEqual({ id: "rona-color", amount: 100 })
    expect(hydrateEditSettings({ cameraProfile: { id: "evil", amount: 900 } }).cameraProfile).toEqual({
      id: "rona-color",
      amount: 200
    })
    expect(hydrateEditSettings({ cameraProfile: { id: "linear", amount: -5 } }).cameraProfile).toEqual({
      id: "linear",
      amount: 0
    })
  })
})
