import { describe, it, expect } from "vitest"
import {
  renderSignature,
  isThumbStale,
  displayThumbName
} from "@/shared/entities/image-record/services/render-signature.service"
import { SOURCE_SIG } from "@/shared/entities/image-record/constants/render-signature.constant"
import type { ImageRecord } from "@/shared/entities/image-record/types/image-record.types"
import { createDefaultEditSettings } from "@/shared/entities/edit-settings"

function record(over: Partial<ImageRecord> = {}): ImageRecord {
  return {
    id: "abc123",
    fileName: "a.jpg",
    relativePath: "a.jpg",
    fileSize: 1,
    mimeType: "image/jpeg",
    dimensions: { width: 100, height: 100 },
    captureDate: "2020-01-01T00:00:00Z",
    importDate: "2020-01-01T00:00:00Z",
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
    phash: "",
    isRaw: false,
    unsupported: false,
    missing: false,
    processed: false,
    ...over
  }
}

describe("renderSignature", () => {
  it("is SOURCE for an unedited non-RAW (import thumbnail already matches)", () => {
    expect(renderSignature(record())).toBe(SOURCE_SIG)
  })

  it("always signs a RAW, even unedited (camera JPEG != demosaic)", () => {
    expect(renderSignature(record({ isRaw: true }))).not.toBe(SOURCE_SIG)
  })

  it("changes when the edit changes", () => {
    const before = renderSignature(record({ processed: true }))
    const edited = createDefaultEditSettings()
    edited.exposure = 1.5
    const after = renderSignature(record({ processed: true, editSettings: edited }))
    expect(after).not.toBe(before)
  })

  it("is stable for identical settings across two record identities", () => {
    const s = createDefaultEditSettings()
    s.contrast = 20
    expect(renderSignature(record({ processed: true, editSettings: s }))).toBe(
      renderSignature(record({ processed: true, editSettings: { ...s } }))
    )
  })

  it("reacts to masks, not just top-level settings", () => {
    const plain = renderSignature(record({ processed: true }))
    const masked = renderSignature(
      record({
        processed: true,
        masks: [{ id: "m1", kind: "radial" } as unknown as ImageRecord["masks"][number]]
      })
    )
    expect(masked).not.toBe(plain)
  })

  it("CATCHES a batch sync that bypasses the editor: two off-screen targets change sig", () => {
    // syncSettings/matchTotalExposures mutate editSettings directly on the
    // record. This is exactly what a writeBack-hooked trigger would miss.
    const target = record({ processed: false })
    const before = renderSignature(target)
    const syncedSettings = createDefaultEditSettings()
    syncedSettings.temp = 6500
    const synced = record({ processed: true, editSettings: syncedSettings })
    expect(renderSignature(synced)).not.toBe(before)
  })
})

describe("isThumbStale", () => {
  it("is fresh when the stored sig matches the current one", () => {
    const img = record({ processed: true })
    expect(isThumbStale(img, renderSignature(img))).toBe(false)
  })

  it("treats a missing stored sig as SOURCE", () => {
    expect(isThumbStale(record(), undefined)).toBe(false) // unedited non-RAW
    expect(isThumbStale(record({ isRaw: true }), undefined)).toBe(true) // RAW always
  })
})

describe("displayThumbName", () => {
  it("keeps the legacy name for the SOURCE generation", () => {
    expect(displayThumbName("abc", SOURCE_SIG)).toBe("abc.jpg")
  })

  it("versions the filename for an edited generation", () => {
    expect(displayThumbName("abc", "x9")).toBe("abc.x9.jpg")
  })
})
