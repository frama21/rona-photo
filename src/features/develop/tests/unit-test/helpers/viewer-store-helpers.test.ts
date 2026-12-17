/** Small helpers of the Develop viewer that act on the editor store: crop actions, mask gizmos, zoom buttons, photo navigation. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../../test/store-test-utils"
import type { Mask } from "@/core/entities/masks"
import type { EditSettings } from "@/core/entities/edit-settings"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"

const loadMaskBitmap = vi.fn<(ref: string) => Promise<ImageBitmap | null>>()
const getLutForSettings = vi.fn(async (_settings: EditSettings) => null)
await mockModule("@/shared/services/catalog", async original => ({
  ...original,
  loadMaskBitmap,
  getLutForSettings
}))

import { useAppStore } from "@/app/stores"
import { MAX_MASKS_PER_IMAGE, MAX_ZOOM, MIN_ZOOM } from "@/app/config"
import { useEditorStore } from "../../../stores"
import { applyCropAspect, commitCrop } from "../../../components/viewer/helpers/crop-actions.helpers"
import { ensureMask } from "../../../components/viewer/helpers/mask-gizmos.helpers"
import { zoomTo } from "../../../components/viewer/helpers/zoom-controls.helpers"
import { navigateBy } from "../../../components/viewer/helpers/navigate-by.helpers"
import {
  loadZoomSetup,
  zoomSetupKey,
  zoomSourceFormat
} from "../../../components/viewer/helpers/zoom-tiles.helpers"
import { makeImageRecord } from "@/test/factories"

const ed = () => useEditorStore.getState()
const record = (id = "a") => useAppStore.getState().catalog.images.find(i => i.id === id)!

beforeEach(() => {
  vi.clearAllMocks()
  resetStore(["a", "b", "c"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
})
afterEach(() => vi.restoreAllMocks())

describe("applyCropAspect", () => {
  it("stores the preset, re-centres the rect on that ratio, enables the crop and commits one history entry", () => {
    applyCropAspect("1:1", 1.5)
    const crop = ed().editSettings.crop
    expect(crop.aspectRatio).toBe("1:1")
    expect(crop.enabled).toBe(true)
    // A square on a 3:2 photo: two thirds of the width, centred.
    expect(crop.rect.width / crop.rect.height).toBeCloseTo(1 / 1.5, 5)
    expect(crop.rect.x + crop.rect.width / 2).toBeCloseTo(0.5, 5)
    expect(record().history.map(h => h.label)).toEqual(["Crop Aspect 1:1"])
  })

  it("keeps the rect for a free ratio and stores a custom ratio when given one", () => {
    const before = { ...ed().editSettings.crop.rect }
    applyCropAspect("free", 1.5)
    expect(ed().editSettings.crop.rect).toEqual(before)
    applyCropAspect("custom", 1.5, [2, 1])
    expect(ed().editSettings.crop.customRatio).toEqual([2, 1])
    const { width, height } = ed().editSettings.crop.rect
    expect((width * 1.5) / height).toBeCloseTo(2, 5)
  })
})

describe("commitCrop", () => {
  it("applies the crop, records it and leaves the tool", () => {
    ed().setActiveTool("crop")
    commitCrop()
    expect(ed().editSettings.crop.enabled).toBe(true)
    expect(ed().activeTool).toBe("none")
    expect(record().history.map(h => h.label)).toEqual(["Crop"])
  })
})

describe("ensureMask", () => {
  it("creates a mask of the kind when none is active, and returns its id", () => {
    const id = ensureMask("linear")
    expect(id).not.toBeNull()
    expect<unknown>(ed().masks.map(m => [m.id, m.kind])).toEqual([[id, "linear"]])
    expect(ed().activeMaskId).toBe(id)
  })

  it("reuses the active mask of that kind, and adds another for a different kind", () => {
    const first = ensureMask("radial")
    expect(ensureMask("radial")).toBe(first)
    expect(ed().masks).toHaveLength(1)
    const second = ensureMask("brush")
    expect(second).not.toBe(first)
    expect(ed().masks).toHaveLength(2)
  })

  it("returns null when no mask can be added", () => {
    for (let i = 0; i < MAX_MASKS_PER_IMAGE; i++) ed().addMask("linear")
    expect(ed().masks).toHaveLength(MAX_MASKS_PER_IMAGE)
    expect(ensureMask("radial")).toBeNull()
    expect(ed().masks).toHaveLength(MAX_MASKS_PER_IMAGE)
  })
})

describe("zoomTo", () => {
  it("0 fits the photo and recentres it", () => {
    ed().setZoom(4)
    ed().setPan({ x: 30, y: -20 })
    zoomTo(0)
    expect(ed().zoom).toBe(0)
    expect(ed().pan).toEqual({ x: 0, y: 0 })
  })

  it("sets a zoom factor within the limits and leaves the pan alone", () => {
    ed().setPan({ x: 5, y: 6 })
    zoomTo(2)
    expect(ed().zoom).toBe(2)
    expect(ed().pan).toEqual({ x: 5, y: 6 })
    zoomTo(1000)
    expect(ed().zoom).toBe(MAX_ZOOM)
    zoomTo(0.0001)
    expect(ed().zoom).toBe(MIN_ZOOM)
  })
})

describe("navigateBy", () => {
  beforeEach(() => {
    useAppStore.setState(s => void (s.catalog.sort = { field: "fileName", direction: "asc" }))
  })

  it("opens the next and the previous photo in the visible order", () => {
    ed().openInEditor("b")
    navigateBy(1)
    expect(ed().editingImageId).toBe("c")
    navigateBy(-1)
    navigateBy(-1)
    expect(ed().editingImageId).toBe("a")
  })

  it("stays on the first and last photo", () => {
    navigateBy(-1)
    expect(ed().editingImageId).toBe("a")
    ed().openInEditor("c")
    navigateBy(1)
    expect(ed().editingImageId).toBe("c")
  })

  it("follows the filter: a photo that is filtered out is skipped", () => {
    useAppStore.setState(s => void (s.catalog.images[1] = makeImageRecord("b", { flag: "reject" })))
    useAppStore.setState(s => void (s.catalog.filter.hideRejected = true))
    navigateBy(1)
    expect(ed().editingImageId).toBe("c")
  })

  it("does nothing when the open photo is not in the visible list", () => {
    useEditorStore.setState({ editingImageId: "gone" })
    navigateBy(1)
    expect(ed().editingImageId).toBe("gone")
  })
})

describe("zoom tiles setup", () => {
  const ai = (id: string, bitmapRef?: string) => ({ id, kind: "ai-subject", bitmapRef }) as unknown as Mask

  it("reads the original as enhanced DNG, RAW or a plain image", () => {
    expect(
      zoomSourceFormat(
        makeImageRecord("a", {
          enhanced: { type: "denoise", sourceId: "x", at: "2026-01-01T00:00:00.000Z" } as never,
          isRaw: true
        })
      )
    ).toBe("enhanced-dng")
    expect(zoomSourceFormat(makeImageRecord("a", { isRaw: true }))).toBe("raw")
    expect(zoomSourceFormat(makeImageRecord("a"))).toBe("image")
  })

  it("keys the setup by the LUT in use and the AI mask bitmaps, ignoring everything else", () => {
    const settings = createDefaultEditSettings()
    const withLut = { ...settings, lut: { ...settings.lut, enabled: true, fileName: "warm.cube" } }
    expect(zoomSetupKey(settings, [])).toBe("|")
    expect(zoomSetupKey(withLut, [])).toBe("warm.cube|")
    expect(
      zoomSetupKey({ ...settings, lut: { ...settings.lut, enabled: false, fileName: "warm.cube" } }, [])
    ).toBe("|")
    const masks = [
      ai("m1", "m1.png"),
      ai("m2"),
      { id: "m3", kind: "linear" } as unknown as Mask,
      ai("m4", "m4.png")
    ]
    expect(zoomSetupKey(settings, masks)).toBe("|m1.png,m4.png")
  })

  it("loads the bitmaps of the AI masks that have one, and offers them for transfer", async () => {
    const bitmap = { close: vi.fn() } as unknown as ImageBitmap
    loadMaskBitmap.mockImplementation(async ref => (ref === "m1.png" ? bitmap : null))
    const lut = { size: 2 }
    getLutForSettings.mockResolvedValue(lut as never)
    const masks = [
      ai("m1", "m1.png"),
      ai("gone", "gone.png"),
      ai("nobitmap"),
      { id: "l", kind: "linear" } as unknown as Mask
    ]
    const { setup, transfer } = await loadZoomSetup(createDefaultEditSettings(), masks)
    expect(loadMaskBitmap.mock.calls.map(c => c[0])).toEqual(["m1.png", "gone.png"])
    expect<unknown>(setup).toEqual({ lut, aiMaskBitmaps: [{ id: "m1", bitmap }] })
    expect(transfer).toEqual([bitmap])
  })
})
