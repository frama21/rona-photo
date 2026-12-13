import { describe, it, expect } from "vitest"
import {
  renderSignature,
  fnv1a,
  isThumbStale,
  displayThumbName
} from "@/shared/entities/image-record/services/render-signature.service"
import {
  SOURCE_SIG,
  THUMB_ENGINE_VERSION
} from "@/shared/entities/image-record/constants/render-signature.constants"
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

  it("signs detail parameters in use with ds:1 and leaves every other signature alone (ADR-0049)", () => {
    const withEdit = (mutate: (e: ReturnType<typeof createDefaultEditSettings>) => void) => {
      const e = createDefaultEditSettings()
      e.sharpening.amount = 0
      mutate(e)
      return e
    }
    const plain = withEdit(e => {
      e.exposure = 1
    })
    const sig = (e: typeof plain) => renderSignature(record({ processed: true, editSettings: e }))
    // The expected value is today's formula without the ds term: a byte-identical signature. Settings from before the
    // tone curve (ADR-0052) had no `toneCurve`; a straight one is left out so those signatures stay too.
    const pre = (e: typeof plain) => ({ ...e, toneCurve: undefined })
    const legacy = fnv1a(JSON.stringify({ v: THUMB_ENGINE_VERSION, raw: false, edit: pre(plain), masks: [] }))
    expect(sig(plain)).toBe(legacy)
    for (const e of [
      withEdit(x => (x.sharpening.amount = 20)),
      withEdit(x => (x.clarity = 10)),
      withEdit(x => (x.noiseReduction.luminance = 10)),
      withEdit(x => (x.noiseReduction.color = 10)),
      withEdit(x => (x.grain.amount = 10))
    ]) {
      const base = fnv1a(JSON.stringify({ v: THUMB_ENGINE_VERSION, raw: false, edit: pre(e), masks: [] }))
      expect(sig(e)).not.toBe(base)
      expect(sig(e)).toBe(
        fnv1a(JSON.stringify({ v: THUMB_ENGINE_VERSION, raw: false, edit: pre(e), masks: [], ds: 1 }))
      )
    }
    // A bent curve is part of the look, so it re-signs.
    const curved = withEdit(e => {
      e.exposure = 1
      e.toneCurve.rgb = [
        [0, 0.1],
        [1, 1]
      ]
    })
    expect(sig(curved)).not.toBe(legacy)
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

  it("reacts to the camera profile and its Amount, retouch spots and the LUT (they are all inside the settings)", () => {
    const base = record({ isRaw: true, processVersion: 2 })
    const sig = renderSignature(base)
    const profile = createDefaultEditSettings()
    profile.cameraProfile = { ...profile.cameraProfile, id: "rona-neutral" }
    const amount = createDefaultEditSettings()
    amount.cameraProfile = { ...amount.cameraProfile, amount: 60 }
    const lut = createDefaultEditSettings()
    lut.lut = { ...lut.lut, enabled: true, fileName: "x.cube" }
    const sigs = [profile, amount, lut].map(editSettings =>
      renderSignature(record({ isRaw: true, processVersion: 2, editSettings }))
    )
    expect(new Set([sig, ...sigs]).size).toBe(4)
  })

  it("re-signs a photo when the LUT behind the same file name changes content, and only then", () => {
    const withLut = (hash?: string) => {
      const editSettings = createDefaultEditSettings()
      editSettings.lut = { ...editSettings.lut, enabled: true, fileName: "x.cube", ...(hash ? { hash } : {}) }
      return renderSignature(record({ isRaw: true, processVersion: 2, editSettings }))
    }
    expect(withLut("aaa")).not.toBe(withLut("bbb"))
    expect(withLut("aaa")).toBe(withLut("aaa"))
    // A photo without the hash (applied before it existed) keeps the signature it always had.
    expect(withLut()).toBe(withLut(undefined))
    expect(withLut()).not.toBe(withLut("aaa"))
  })

  it("re-signs an AI-enhanced photo (it renders from its own source) without touching any other signature", () => {
    const plain = record({ isRaw: true, processVersion: 2 })
    const enhanced = record({ isRaw: true, processVersion: 2, enhanced: { mode: "denoise" } as never })
    expect(renderSignature(enhanced)).not.toBe(renderSignature(plain))
    // Existing projects keep their thumbnails: a photo that was never enhanced signs exactly as before.
    expect(renderSignature(plain)).toBe(renderSignature(record({ isRaw: true, processVersion: 2 })))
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
