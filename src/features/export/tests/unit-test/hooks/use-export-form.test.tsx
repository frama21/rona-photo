/** The export dialog's form: restored settings, presets, the watermark logo, the destination and the photos. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../../test/store-test-utils"
import type { ExportSettings } from "@/core/entities/preset"
import { MAX_LOGO_BYTES } from "../../../constants"

const svc = {
  canPickExportFolder: vi.fn(() => true),
  getLastExportFolder: vi.fn<() => Promise<FileSystemDirectoryHandle | null>>(async () => null),
  getLastExportSettings: vi.fn<() => Promise<ExportSettings | null>>(async () => null),
  pickExportFolder: vi.fn<() => Promise<FileSystemDirectoryHandle | null>>(async () => null),
  saveWatermarkImage: vi.fn<(file: Blob) => Promise<string>>(async () => "logo-1.png"),
  watermarkImageUrl: vi.fn<(ref: string) => Promise<string | null>>(async ref => `blob:${ref}`)
}
await mockModule("@/features/export/services", () => svc)
const toast = vi.fn()
const promptDialog = vi.fn<(o: Record<string, unknown>) => Promise<string | null>>(async () => "Web")
await mockModule("@/shared/components/ui", () => ({ toast, promptDialog }))

import { useAppStore } from "@/app/stores"
import { useExportForm } from "../../../hooks/useExportForm"

const folder = { name: "Out" } as unknown as FileSystemDirectoryHandle
const revoke = vi.fn<(url: string) => void>()
const realRevoke = URL.revokeObjectURL
const catalog = () => useAppStore.getState().catalog

beforeEach(() => {
  vi.clearAllMocks()
  svc.canPickExportFolder.mockReturnValue(true)
  svc.getLastExportFolder.mockResolvedValue(null)
  svc.getLastExportSettings.mockResolvedValue(null)
  svc.saveWatermarkImage.mockResolvedValue("logo-1.png")
  svc.watermarkImageUrl.mockImplementation(async ref => `blob:${ref}`)
  promptDialog.mockResolvedValue("Web")
  resetStore(["a", "b", "c"])
  URL.revokeObjectURL = revoke
})
afterEach(() => {
  cleanup()
  URL.revokeObjectURL = realRevoke
})

describe("photos and defaults", () => {
  it("starts from the default settings, and a folder destination where the browser can pick one", () => {
    useAppStore.setState(s => void (s.ui.defaultExportQuality = 77))
    const { result } = renderHook(() => useExportForm(false))
    expect(result.current.settings.quality).toBe(77)
    expect(result.current.view).toBe("main")
    expect(result.current.destinationKind).toBe("folder")
    expect(result.current.canPickFolder).toBe(true)
    expect(result.current.watermarkKind).toBe("text")
    expect(result.current.logoUrl).toBeNull()
    expect(svc.getLastExportSettings).not.toHaveBeenCalled() // the dialog is closed
  })

  it("falls back to downloads where a folder cannot be picked", () => {
    svc.canPickExportFolder.mockReturnValue(false)
    const { result } = renderHook(() => useExportForm(false))
    expect(result.current.destinationKind).toBe("downloads")
  })

  it("exports the selected photos, or the active one when none is selected, or nothing", () => {
    const { result, rerender } = renderHook(() => useExportForm(false))
    expect(result.current.records.map(r => r.id)).toEqual(["a"])
    act(() => catalog().selectImage("b"))
    rerender()
    expect(result.current.records.map(r => r.id)).toEqual(["b"])
    act(() => useAppStore.setState(s => void (s.catalog.selectedImageIds = ["a", "c"])))
    rerender()
    expect(result.current.records.map(r => r.id)).toEqual(["a", "c"])
    act(() =>
      useAppStore.setState(s => void ((s.catalog.selectedImageIds = []), (s.catalog.activeImageId = null)))
    )
    rerender()
    expect(result.current.records).toEqual([])
    expect(result.current.outputSize).toBeNull()
  })

  it("works out the size of the first photo as it will come out", () => {
    const { result } = renderHook(() => useExportForm(false))
    expect(result.current.outputSize).toEqual({ width: 6000, height: 4000 })
    act(() => result.current.update("resizeMode", "long-edge"))
    act(() => result.current.update("resizeValue", 3000))
    expect(result.current.outputSize).toEqual({ width: 3000, height: 2000 })
  })
})

describe("opening the dialog", () => {
  it("restores the last settings (sharpening back to none) and the last folder", async () => {
    svc.getLastExportSettings.mockResolvedValue({ quality: 60, sharpenFor: "screen", metadata: "none" } as never)
    svc.getLastExportFolder.mockResolvedValue(folder)
    const { result } = renderHook(() => useExportForm(true))
    await waitFor(() => expect(result.current.settings.quality).toBe(60))
    expect(result.current.settings.sharpenFor).toBe("none")
    expect(result.current.settings.metadata).toBe("copyright") // an old "no metadata" now keeps the copyright
    await waitFor(() => expect(result.current.exportFolder).toBe(folder))
  })

  it("goes back to the settings view each time it opens, and keeps defaults when nothing was saved", async () => {
    const { result, rerender } = renderHook(({ open }) => useExportForm(open), { initialProps: { open: true } })
    act(() => result.current.setView("watermark"))
    expect(result.current.view).toBe("watermark")
    rerender({ open: false })
    rerender({ open: true })
    expect(result.current.view).toBe("main")
    await waitFor(() => expect(svc.getLastExportFolder).toHaveBeenCalledTimes(2))
    expect(result.current.exportFolder).toBeNull()
  })

  it("ignores what the storage answers after the dialog closed", async () => {
    let answer!: (s: ExportSettings) => void
    let folderAnswer!: (h: FileSystemDirectoryHandle) => void
    svc.getLastExportSettings.mockReturnValueOnce(new Promise(res => (answer = res)))
    svc.getLastExportFolder.mockReturnValueOnce(new Promise(res => (folderAnswer = res)))
    const { result, unmount } = renderHook(() => useExportForm(true))
    unmount()
    answer({ quality: 33 } as ExportSettings)
    folderAnswer(folder)
    await act(() => new Promise(r => setTimeout(r, 0)))
    expect(result.current.settings.quality).not.toBe(33)
    expect(result.current.exportFolder).toBeNull()
  })
})

describe("changing settings", () => {
  it("clears the selected preset when a setting or a watermark setting changes", () => {
    catalog().addExportPreset({ id: "p1", name: "Web", settings: { quality: 70 } as ExportSettings })
    const { result } = renderHook(() => useExportForm(false))
    act(() => result.current.applyPreset("p1"))
    expect(result.current.presetId).toBe("p1")
    expect(result.current.settings.quality).toBe(70)
    act(() => result.current.update("quality", 55))
    expect(result.current.presetId).toBe("")
    expect(result.current.settings.quality).toBe(55)
    act(() => result.current.applyPreset("p1"))
    act(() => result.current.updateWatermark("text", "© me"))
    expect(result.current.presetId).toBe("")
    expect(result.current.settings.watermark.text).toBe("© me")
  })

  it("turns camera info on and off through the metadata setting", () => {
    const { result } = renderHook(() => useExportForm(false))
    act(() => result.current.setCameraInfo(true))
    expect(result.current.settings.metadata).toBe("all")
    expect(result.current.cameraInfo).toBe(true)
    act(() => result.current.setCameraInfo(false))
    expect(result.current.settings.metadata).toBe("copyright")
    expect(result.current.cameraInfo).toBe(false)
  })

  it("ignores a preset that no longer exists", () => {
    const { result } = renderHook(() => useExportForm(false))
    act(() => result.current.applyPreset("gone"))
    expect(result.current.presetId).toBe("")
  })
})

describe("presets", () => {
  it("saves the current settings under the name the user types, and selects it", async () => {
    const { result } = renderHook(() => useExportForm(false))
    act(() => result.current.update("quality", 64))
    await act(() => result.current.savePreset())
    const saved = catalog().exportPresets
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ name: "Web", settings: { quality: 64 } })
    expect(result.current.presetId).toBe(saved[0].id)
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "success", title: 'Preset "Web" saved' }))
  })

  it("saves nothing when the name prompt is cancelled", async () => {
    promptDialog.mockResolvedValueOnce(null)
    const { result } = renderHook(() => useExportForm(false))
    await act(() => result.current.savePreset())
    expect(catalog().exportPresets).toEqual([])
    expect(toast).not.toHaveBeenCalled()
  })

  it("deletes the selected preset, and does nothing when none is selected", () => {
    catalog().addExportPreset({ id: "p1", name: "Web", settings: { quality: 70 } as ExportSettings })
    const { result } = renderHook(() => useExportForm(false))
    act(() => result.current.deletePreset())
    expect(catalog().exportPresets).toHaveLength(1)
    act(() => result.current.applyPreset("p1"))
    act(() => result.current.deletePreset())
    expect(catalog().exportPresets).toEqual([])
    expect(result.current.presetId).toBe("")
  })
})

describe("watermark logo", () => {
  const file = (size: number) => ({ size, name: "logo.png" }) as unknown as File

  it("keeps the stored logo's ref on the watermark", async () => {
    const { result } = renderHook(() => useExportForm(false))
    await act(() => result.current.handleLogoUpload(file(100)))
    expect(result.current.settings.watermark.imageRef).toBe("logo-1.png")
  })

  it("refuses a logo over the size limit", async () => {
    const { result } = renderHook(() => useExportForm(false))
    await act(() => result.current.handleLogoUpload(file(MAX_LOGO_BYTES + 1)))
    expect(svc.saveWatermarkImage).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ type: "error", title: "Logo too large" }))
    expect(result.current.settings.watermark.imageRef).toBeNull()
  })

  it("says why a logo could not be stored", async () => {
    svc.saveWatermarkImage.mockRejectedValueOnce(new Error("quota"))
    const { result } = renderHook(() => useExportForm(false))
    await act(() => result.current.handleLogoUpload(file(100)))
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error", title: "Could not load logo", description: "quota" })
    )
  })

  it("previews the logo of an image watermark, and frees the preview when it changes or the dialog goes", async () => {
    const { result, unmount } = renderHook(() => useExportForm(false))
    act(() => result.current.updateWatermark("kind", "image"))
    expect(result.current.logoUrl).toBeNull() // no logo chosen yet
    act(() => result.current.updateWatermark("imageRef", "one.png"))
    await waitFor(() => expect(result.current.logoUrl).toBe("blob:one.png"))
    act(() => result.current.updateWatermark("imageRef", "two.png"))
    await waitFor(() => expect(result.current.logoUrl).toBe("blob:two.png"))
    expect(revoke).toHaveBeenCalledWith("blob:one.png")
    act(() => result.current.updateWatermark("kind", "text"))
    expect(result.current.logoUrl).toBeNull()
    expect(revoke).toHaveBeenCalledWith("blob:two.png")
    unmount()
  })

  it("frees a preview that arrives after the logo was changed again", async () => {
    let late!: (url: string | null) => void
    svc.watermarkImageUrl.mockReturnValueOnce(new Promise(res => (late = res)))
    const { result } = renderHook(() => useExportForm(false))
    act(() => {
      result.current.updateWatermark("kind", "image")
      result.current.updateWatermark("imageRef", "slow.png")
    })
    act(() => result.current.updateWatermark("imageRef", "fast.png"))
    await waitFor(() => expect(result.current.logoUrl).toBe("blob:fast.png"))
    await act(async () => late("blob:slow.png"))
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:slow.png"))
    expect(result.current.logoUrl).toBe("blob:fast.png")
    // A logo that is gone gives no URL, and nothing to free
    revoke.mockClear()
    svc.watermarkImageUrl.mockReturnValueOnce(new Promise(res => (late = res)))
    act(() => result.current.updateWatermark("imageRef", "missing.png"))
    act(() => result.current.updateWatermark("imageRef", "other.png"))
    await act(async () => late(null))
    await waitFor(() => expect(result.current.logoUrl).toBe("blob:other.png"))
    expect(revoke).not.toHaveBeenCalledWith(null)
  })
})

describe("destination", () => {
  it("switches to the folder the user picks, and stays when the picker is cancelled", async () => {
    svc.canPickExportFolder.mockReturnValue(false)
    const { result } = renderHook(() => useExportForm(false))
    expect(result.current.destinationKind).toBe("downloads")
    await act(() => result.current.chooseFolder())
    expect(result.current.destinationKind).toBe("downloads")
    expect(result.current.exportFolder).toBeNull()
    svc.pickExportFolder.mockResolvedValueOnce(folder)
    await act(() => result.current.chooseFolder())
    expect(result.current.destinationKind).toBe("folder")
    expect(result.current.exportFolder).toBe(folder)
  })
})
