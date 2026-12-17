/** What one frame is made of (`frameFor`) and the one-time colour match of a RAW (`matchFor`). */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { makeImageRecord } from "@/test/factories"
import type { ImageRecord } from "@/core/entities/image-record"
import type { LinearImage } from "@/core/color/types"
import type { PhotoLook } from "@/core/entities/edit-settings"

const shouldMatch = vi.fn<(image: ImageRecord) => boolean>()
const loadImportPreview = vi.fn<(image: ImageRecord) => Promise<ImageBitmap | null>>()
const fitPhotoLook =
  vi.fn<(image: ImageRecord, linear: LinearImage, preview: ImageBitmap | null) => Promise<PhotoLook | null>>()
await mockModule("@/shared/services/catalog", async original => ({
  ...original,
  shouldMatch,
  loadImportPreview,
  fitPhotoLook
}))

import { useAppStore } from "@/app/stores"
import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { frameFor, matchFor } from "../../../helpers/use-render-pipeline.helpers"
import { grainSeedFor } from "@/shared/services/catalog"

const photo = makeImageRecord("a", { isRaw: true })

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
})

describe("frameFor", () => {
  const frame = () => frameFor(useAppStore.getState(), photo)

  it("describes the editor's settings, masks and a grain seed that is stable for the photo", () => {
    const e = useEditorStore.getState()
    const f = frame()
    expect(f.settings).toBe(e.editSettings)
    expect(f.masks).toBe(e.masks)
    expect(f.grainSeed).toBe(grainSeedFor(photo))
    expect(f.showOriginal).toBe(false)
    expect(f.draft).toBe(false)
  })

  it("draws the full frame uncropped only while the crop or guided Upright tool is active", () => {
    expect(frame().applyCrop).toBe(true)
    useEditorStore.setState({ activeTool: "crop" })
    expect(frame().applyCrop).toBe(false)
    useEditorStore.setState({ activeTool: "guided-upright" })
    expect(frame().applyCrop).toBe(false)
    useEditorStore.setState({ activeTool: "brush" })
    expect(frame().applyCrop).toBe(true)
  })

  it("follows Before/After and renders a draft while a drag is running", () => {
    useEditorStore.setState({ beforeAfter: true, interactions: 2 })
    expect(frame()).toMatchObject({ showOriginal: true, draft: true })
  })

  describe("mask overlay", () => {
    beforeEach(() => {
      useEditorStore.setState({ showMaskOverlay: true, activeMaskId: "m1", suppressMaskOverlay: false })
      useAppStore.setState(s => ({ ui: { ...s.ui, openPanels: ["masking"] } }))
    })

    it("shows the selected mask while the Masking panel is open", () => {
      expect(frame().maskOverlayId).toBe("m1")
    })

    it("also shows it when the Masking panel is the open mobile sheet", () => {
      useAppStore.setState(s => ({ ui: { ...s.ui, openPanels: [] } }))
      expect(frame().maskOverlayId).toBeNull()
      useDevelopUiStore.setState({ mobileBottomSheet: "masks" })
      expect(frame().maskOverlayId).toBe("m1")
    })

    it("hides it when the switch is off, the panel is closed, or a slider is being dragged", () => {
      useEditorStore.setState({ showMaskOverlay: false })
      expect(frame().maskOverlayId).toBeNull()
      useEditorStore.setState({ showMaskOverlay: true, suppressMaskOverlay: true })
      expect(frame().maskOverlayId).toBeNull()
      useEditorStore.setState({ suppressMaskOverlay: false })
      useAppStore.setState(s => ({ ui: { ...s.ui, openPanels: ["light"] } }))
      expect(frame().maskOverlayId).toBeNull()
    })
  })
})

describe("matchFor", () => {
  const linear = { width: 2, height: 2 } as LinearImage
  const look = { exposure: 1 } as unknown as PhotoLook
  const bitmap = () => ({ close: vi.fn() }) as unknown as ImageBitmap & { close: ReturnType<typeof vi.fn> }

  beforeEach(() => {
    shouldMatch.mockReset().mockReturnValue(true)
    loadImportPreview.mockReset().mockResolvedValue(null)
    fitPhotoLook.mockReset().mockResolvedValue(look)
  })

  it("is skipped (undefined) when the photo does not need a match, without reading its preview", async () => {
    shouldMatch.mockReturnValue(false)
    expect(await matchFor(photo, linear)).toBeUndefined()
    expect(loadImportPreview).not.toHaveBeenCalled()
    expect(fitPhotoLook).not.toHaveBeenCalled()
  })

  it("judges the live record of the catalog, not the copy the caller holds", async () => {
    const live = { ...photo, rating: 5 }
    useAppStore.setState(s => ({ catalog: { ...s.catalog, images: [live] } }))
    await matchFor(photo, linear)
    expect(shouldMatch).toHaveBeenCalledWith(live)
    expect(fitPhotoLook).toHaveBeenCalledWith(live, linear, null)
  })

  it("fits against the preview the caller already has open and leaves it open", async () => {
    const given = bitmap()
    expect(await matchFor(photo, linear, given)).toBe(look)
    expect(loadImportPreview).not.toHaveBeenCalled()
    expect(fitPhotoLook).toHaveBeenCalledWith(photo, linear, given)
    expect(given.close).not.toHaveBeenCalled()
  })

  it("reads the preview from the project when none is given, and frees it afterwards", async () => {
    const own = bitmap()
    loadImportPreview.mockResolvedValue(own)
    expect(await matchFor(photo, linear)).toBe(look)
    expect(fitPhotoLook).toHaveBeenCalledWith(photo, linear, own)
    expect(own.close).toHaveBeenCalledTimes(1)
  })

  it("frees the preview it read also when the fit fails, and passes the failure on", async () => {
    const own = bitmap()
    loadImportPreview.mockResolvedValue(own)
    fitPhotoLook.mockRejectedValue(new Error("no fit"))
    await expect(matchFor(photo, linear)).rejects.toThrow("no fit")
    expect(own.close).toHaveBeenCalledTimes(1)
  })

  it("reports null when it was tried and found nothing", async () => {
    fitPhotoLook.mockResolvedValue(null)
    expect(await matchFor(photo, linear)).toBeNull()
  })
})
