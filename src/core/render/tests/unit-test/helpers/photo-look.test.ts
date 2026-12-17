/** The photo-look rules (ADR-0032) and the preview asset names, with no app around them. */
import { describe, it, expect } from "bun:test"
import { applyPhotoLook, shouldMatch } from "../../../helpers/photo-look.helpers"
import { linearPreviewAssetName, previewAssetName } from "../../../helpers/preview-asset.helpers"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import type { ImageRecord } from "../../../../entities/image-record/types/image-record.types"

const MATCH = { curve: { contrast: 1.2, pivot: 0.6, white: 1.2 }, saturation: 1, sectors: [] }
const raw = () =>
  ({
    id: "a",
    isRaw: true,
    processVersion: 2,
    editSettings: createDefaultEditSettings(),
    masks: [],
    history: [],
    historyIndex: -1
  }) as unknown as ImageRecord

describe("applyPhotoLook", () => {
  it("stores the match without a history step, and tries a photo once", () => {
    const record = raw()
    expect(shouldMatch(record)).toBe(true)
    expect(applyPhotoLook(record, { match: MATCH, monochrome: false }, () => "x")).toBe(true)
    expect(record.editSettings.cameraProfile.match).toEqual(MATCH)
    expect(record.history).toEqual([])
    expect(shouldMatch(record)).toBe(false)
    expect(applyPhotoLook(record, null, () => "x")).toBe(false)
  })

  it("follows a black-and-white camera preview as one history step, with the caller's id", () => {
    const record = raw()
    applyPhotoLook(record, { match: MATCH, monochrome: true }, () => "step-1")
    expect(record.editSettings.monochrome).toBe(true)
    expect(record.history.map(h => h.id)).toEqual(["step-1"])
  })
})

describe("preview asset names", () => {
  it("separates a RAW's demosaic preview and linear source from the import preview", () => {
    expect(previewAssetName(raw())).toBe("a-pv2.jpg")
    expect(previewAssetName({ ...raw(), isRaw: false })).toBe("a.jpg")
    expect(linearPreviewAssetName(raw())).toBe("a-pv2.lin")
  })
})
