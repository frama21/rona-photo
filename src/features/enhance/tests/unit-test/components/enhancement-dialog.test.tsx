/** The Enhancement dialog: what it shows for the chosen photos, the two choices, their settings, and Run. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "../../../../../test/store-test-utils"

const installed = { denoise: true, "superres-x4": true }
const probeModel = vi.fn(async (kind: "denoise" | "superres-x4") => installed[kind])
const executeEnhancement = vi.fn(async (..._args: unknown[]) => undefined)
await mockModule("@/shared/services/enhance/helpers", async original => ({
  ...original,
  probeModel,
  executeEnhancement
}))
let thumbnails = true
await mockModule("@/shared/services/catalog", async original => ({
  ...original,
  useThumbnail: (image: { id: string }) => (thumbnails ? `blob:${image.id}` : null)
}))

import { useAppStore } from "@/app/stores"
import { EnhancementDialog } from "../../../pages/EnhancePage"
import { useEnhanceStore } from "../../../stores"

const ui = () => useAppStore.getState().ui

/** Opens the dialog for the given photos (the second argument lists the RAW ones). */
function openFor(ids: string[], rawIds: string[]) {
  resetStore(ids)
  act(() =>
    useAppStore.setState(s => {
      s.catalog.images = ids.map(id => makeImageRecord(id, { isRaw: rawIds.includes(id) }))
    })
  )
  act(() => ui().openEnhanceDialog(ids))
}

/** The models are probed when the dialog opens: wait until that has landed. */
const probed = () => waitFor(() => expect(probeModel).toHaveBeenCalledTimes(2))

beforeEach(() => {
  vi.clearAllMocks()
  installed.denoise = true
  installed["superres-x4"] = true
  thumbnails = true
  act(() => useEnhanceStore.getState().set({ selected: "denoise", strength: 99, scale: 4, mode: "replace" }))
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("EnhancementDialog", () => {
  it("opens from the defaults, whatever the last run left, and probes which models are installed", async () => {
    openFor(["a"], ["a"])
    render(<EnhancementDialog />)
    await probed()
    expect(screen.getByRole("heading", { name: "Enhancement" })).toBeInTheDocument()
    const s = useEnhanceStore.getState()
    expect([s.selected, s.strength, s.scale, s.mode]).toEqual([null, 50, 2, "duplicate"])
    expect(screen.getByText("Select an enhancement to configure it.")).toBeInTheDocument()
    expect(screen.getByText("1 RAW photo will be enhanced")).toBeInTheDocument()
  })

  it("counts the RAW photos and says how many others are skipped", async () => {
    openFor(["a", "b", "c"], ["a", "b"])
    render(<EnhancementDialog />)
    await probed()
    expect(screen.getByText("2 RAW photos will be enhanced")).toBeInTheDocument()
    expect(screen.getByText("(1 non-RAW file skipped)")).toBeInTheDocument()
  })

  it("says so when no RAW photo is selected, and Enhance stays disabled", async () => {
    openFor(["a"], [])
    render(<EnhancementDialog />)
    await probed()
    expect(screen.getByText("No RAW photos selected")).toBeInTheDocument()
    expect(screen.getByText("(1 non-RAW file skipped)")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /AI Denoise/ }))
    expect(screen.getByRole("button", { name: "Enhance" })).toBeDisabled()
  })

  it("marks a missing model on its card and keeps Enhance disabled for it", async () => {
    installed.denoise = false
    openFor(["a"], ["a"])
    render(<EnhancementDialog />)
    const denoise = screen.getByRole("button", { name: /AI Denoise/ })
    await waitFor(() => expect(denoise.textContent).toContain("AI model not installed"))
    expect(screen.getByRole("button", { name: /AI Super-Resolution/ }).textContent).not.toContain("not installed")
    fireEvent.click(denoise)
    expect(screen.getByRole("button", { name: "Enhance" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: /AI Super-Resolution/ }))
    expect(screen.getByRole("button", { name: "Enhance" })).toBeEnabled()
  })

  it("selecting Denoise shows the preview, its strength and slider; the slider changes the caption", async () => {
    openFor(["a", "b"], ["a", "b"])
    render(<EnhancementDialog />)
    await probed()
    const card = screen.getByRole("button", { name: /AI Denoise/ })
    expect(card.getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(card)
    expect(card.getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("img", { name: "a.jpg" }).getAttribute("src")).toBe("blob:a")
    expect(screen.getByText("Denoise, 50%, first of 2")).toBeInTheDocument()
    expect(screen.getByText("50%", { selector: "span" })).toBeInTheDocument()
    act(() => useEnhanceStore.getState().set({ strength: 70 }))
    expect(screen.getByText("Denoise, 70%, first of 2")).toBeInTheDocument()
    expect(screen.getByRole("slider", { name: "Denoise strength" }).getAttribute("aria-valuenow")).toBe("70")
  })

  it("shows the caption without a picture while the thumbnail is not ready", async () => {
    thumbnails = false
    openFor(["a"], ["a"])
    render(<EnhancementDialog />)
    await probed()
    fireEvent.click(screen.getByRole("button", { name: /AI Denoise/ }))
    expect(screen.queryByRole("img")).toBeNull()
    expect(screen.getByText("Denoise, 50%")).toBeInTheDocument()
  })

  it("the strength slider writes its value to the choices", async () => {
    openFor(["a"], ["a"])
    render(<EnhancementDialog />)
    await probed()
    fireEvent.click(screen.getByRole("button", { name: /AI Denoise/ }))
    vi.useFakeTimers()
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(cb => setTimeout(() => cb(0), 16) as never)
    const slider = screen.getByRole("slider", { name: "Denoise strength" })
    fireEvent.keyDown(slider, { key: "ArrowRight" })
    fireEvent.keyUp(slider, { key: "ArrowRight" })
    act(() => void vi.advanceTimersByTime(20))
    vi.useRealTimers()
    vi.restoreAllMocks()
    expect(useEnhanceStore.getState().strength).toBe(51)
  })

  it("selecting Super-Resolution offers 2x and 4x, and the scale reaches the caption", async () => {
    openFor(["a"], ["a"])
    render(<EnhancementDialog />)
    await probed()
    fireEvent.click(screen.getByRole("button", { name: /AI Super-Resolution/ }))
    expect(screen.getByText("Super-resolution, 2×")).toBeInTheDocument()
    expect(screen.queryByRole("slider")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "4×" }))
    expect(useEnhanceStore.getState().scale).toBe(4)
    expect(screen.getByText("Super-resolution, 4×")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "2×" }))
    expect(useEnhanceStore.getState().scale).toBe(2)
  })

  it("Output switches between duplicate and replace, with the matching hint for one or many photos", async () => {
    openFor(["a"], ["a"])
    render(<EnhancementDialog />)
    await probed()
    expect(screen.getByText("Keeps the original and adds an enhanced copy.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Replace" }))
    expect(useEnhanceStore.getState().mode).toBe("replace")
    expect(screen.getByText("Overwrites this photo with the enhanced version.")).toBeInTheDocument()
    cleanup()

    openFor(["a", "b"], ["a", "b"])
    render(<EnhancementDialog />)
    await waitFor(() => expect(probeModel).toHaveBeenCalledTimes(4))
    expect(screen.getByText("Keeps the originals and adds enhanced copies.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Replace" }))
    expect(screen.getByText("Overwrites these photos with the enhanced versions.")).toBeInTheDocument()
  })

  it("runs denoise on the RAW photos only, closes the dialog and hands over strength and mode", async () => {
    openFor(["a", "b", "c"], ["a", "c"])
    render(<EnhancementDialog />)
    await probed()
    act(() => useEnhanceStore.getState().set({ strength: 80 }))
    fireEvent.click(screen.getByRole("button", { name: /AI Denoise/ }))
    fireEvent.click(screen.getByRole("button", { name: "Enhance 2" }))
    expect(ui().enhanceDialogOpen).toBe(false)
    expect(executeEnhancement).toHaveBeenCalledTimes(1)
    const [targets, option, mode] = executeEnhancement.mock.calls[0] as [Array<{ id: string }>, unknown, string]
    expect(targets.map(t => t.id)).toEqual(["a", "c"])
    expect(option).toEqual({ type: "denoise", strength: 80 })
    expect(mode).toBe("duplicate")
  })

  it("runs super-resolution at the chosen scale in replace mode", async () => {
    openFor(["a"], ["a"])
    render(<EnhancementDialog />)
    await probed()
    fireEvent.click(screen.getByRole("button", { name: /AI Super-Resolution/ }))
    fireEvent.click(screen.getByRole("button", { name: "4×" }))
    fireEvent.click(screen.getByRole("button", { name: "Replace" }))
    fireEvent.click(screen.getByRole("button", { name: "Enhance" }))
    expect(executeEnhancement.mock.calls[0].slice(1)).toEqual([{ type: "superres", scale: 4 }, "replace"])
  })

  it("Enhance does nothing until a choice is made, and Cancel closes without running", async () => {
    openFor(["a"], ["a"])
    render(<EnhancementDialog />)
    await probed()
    expect(screen.getByRole("button", { name: "Enhance" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(ui().enhanceDialogOpen).toBe(false)
    expect(executeEnhancement).not.toHaveBeenCalled()
  })

  it("warns about a slow device, and says nothing on a fast one", async () => {
    openFor(["a"], ["a"])
    const { unmount } = render(<EnhancementDialog />)
    await probed()
    expect(screen.queryByText(/This device may take several minutes/)).toBeNull()
    unmount()
    stubGetter(navigator, "hardwareConcurrency", () => 2)
    render(<EnhancementDialog />)
    expect(screen.getByText(/This device may take several minutes/)).toBeInTheDocument()
  })

  it("ignores a probe that lands after the dialog closed", async () => {
    let land!: (v: boolean) => void
    probeModel.mockImplementation(() => new Promise<boolean>(res => (land = res)))
    openFor(["a"], ["a"])
    render(<EnhancementDialog />)
    await waitFor(() => expect(probeModel).toHaveBeenCalledTimes(2))
    act(() => ui().closeEnhanceDialog())
    await act(async () => land(false))
    expect(useEnhanceStore.getState().models).toEqual({ denoise: true, superres: true })
    probeModel.mockImplementation(async kind => installed[kind])
  })
})
