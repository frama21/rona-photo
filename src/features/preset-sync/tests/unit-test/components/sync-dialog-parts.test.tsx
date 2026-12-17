/** The pieces of the Sync dialog: source summary and thumbnail, Match Total Exposures, and the Sync footer. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { makeImageRecord } from "@/test/factories"
import { useAppStore } from "@/app/stores"

const toast = vi.fn()
await mockModule("@/shared/components/ui", () => ({ toast }))
let thumbUrl: string | null = null
await mockModule("@/shared/services/catalog", () => ({ useThumbnail: () => thumbUrl }))

const { MatchExposures, SourceThumb, SyncFooter, SyncSourceSummary } = await import("../../../components")
const { usePresetSyncStore } = await import("../../../stores")
const { Dialog, DialogContent, DialogTitle } = await import("@/shared/components/ui")

const metered = { shutter: 1 / 125, aperture: 2.8, iso: 100 }

/**
 * Loads photos and the selection.
 * @param active - The active photo id.
 * @param selected - The selected photo ids.
 * @param exif - EXIF per photo id (default: nothing to meter).
 */
function load(active: string | null, selected: string[], exif: Record<string, object> = {}) {
  useAppStore.setState(s => {
    s.catalog.images = ["a", "b", "c"].map(id => makeImageRecord(id, { exif: exif[id] ?? {} }))
    s.catalog.activeImageId = active
    s.catalog.selectedImageIds = selected
  })
}

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  usePresetSyncStore.getState().reset()
  toast.mockClear()
  thumbUrl = null
})
afterEach(cleanup)

describe("SourceThumb", () => {
  it("shows a placeholder until the thumbnail exists, then the photo", () => {
    const image = makeImageRecord("a")
    const { container, rerender } = render(<SourceThumb image={image} />)
    expect(container.querySelector("img")).toBeNull()
    thumbUrl = "blob:thumb-a"
    rerender(<SourceThumb image={image} />)
    const img = screen.getByRole("img", { name: "a.jpg" })
    expect(img.getAttribute("src")).toBe("blob:thumb-a")
  })
})

describe("SyncSourceSummary", () => {
  it("names the active photo and counts the other selected photos", () => {
    load("a", ["a", "b", "c"])
    const { container } = render(<SyncSourceSummary />)
    expect(screen.getByText("a.jpg")).toBeInTheDocument()
    expect(screen.getByText("Source photo")).toBeInTheDocument()
    expect(container.textContent).toContain("2")
  })

  it("says so when there is no active photo", () => {
    load(null, ["b"])
    render(<SyncSourceSummary />)
    expect(screen.getByText("No active photo selected.")).toBeInTheDocument()
    expect(screen.queryByText("Source photo")).toBeNull()
  })
})

describe("MatchExposures", () => {
  it("is disabled without a source or targets", () => {
    load("a", ["a"])
    render(<MatchExposures />)
    expect(screen.getByRole("button", { name: "Match" }).hasAttribute("disabled")).toBe(true)
  })

  it("offsets the targets' exposure, toasts the count with the skipped ones and closes the dialog", () => {
    load("a", ["a", "b", "c"], { a: metered, b: { ...metered, shutter: 1 / 250 } })
    useAppStore.getState().ui.setPresetSyncOpen(true)
    render(<MatchExposures />)
    fireEvent.click(screen.getByRole("button", { name: "Match" }))
    const [a, b, c] = useAppStore.getState().catalog.images
    expect(b.editSettings.exposure).toBeCloseTo(a.editSettings.exposure + 1, 5) // one stop darker shutter
    expect(c.editSettings.exposure).toBe(0)
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast.mock.calls[0]?.[0]).toMatchObject({
      type: "success",
      title: "Exposure matched on 1 photo",
      description: "1 skipped — no shutter/aperture/ISO in EXIF."
    })
    expect(useAppStore.getState().ui.presetSyncOpen).toBe(false)
  })

  it("leaves out the skipped note when every target matched", () => {
    load("a", ["a", "b"], { a: metered, b: metered })
    render(<MatchExposures />)
    fireEvent.click(screen.getByRole("button", { name: "Match" }))
    expect(toast.mock.calls[0]?.[0]).toMatchObject({
      title: "Exposure matched on 1 photo",
      description: undefined
    })
  })

  it("warns and keeps the dialog open when no target can be metered", () => {
    load("a", ["a", "b"], { a: metered })
    useAppStore.getState().ui.setPresetSyncOpen(true)
    render(<MatchExposures />)
    fireEvent.click(screen.getByRole("button", { name: "Match" }))
    expect(toast.mock.calls[0]?.[0]).toMatchObject({ type: "warning", title: "Could not match exposures" })
    expect(useAppStore.getState().ui.presetSyncOpen).toBe(true)
  })
})

describe("SyncFooter", () => {
  /** The footer needs a dialog around it (DialogFooter). */
  const renderFooter = () =>
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Sync</DialogTitle>
          <SyncFooter />
        </DialogContent>
      </Dialog>
    )

  it("with no targets shows a plain Sync that is disabled", () => {
    load("a", ["a"])
    renderFooter()
    const sync = screen.getByRole("button", { name: "Sync" })
    expect(sync.hasAttribute("disabled")).toBe(true)
  })

  it("is disabled when every panel is unticked", () => {
    load("a", ["a", "b"])
    usePresetSyncStore.setState({ checked: [] })
    renderFooter()
    expect(screen.getByRole("button", { name: "Sync 1 photo" }).hasAttribute("disabled")).toBe(true)
  })

  it("copies the ticked panels to the targets, toasts and closes", () => {
    load("a", ["a", "b", "c"])
    useAppStore.setState(s => void (s.catalog.images[0]!.editSettings.exposure = 0.7))
    useAppStore.getState().ui.setPresetSyncOpen(true)
    renderFooter()
    fireEvent.click(screen.getByRole("button", { name: "Sync 2 photos" }))
    const images = useAppStore.getState().catalog.images
    expect(images[1]!.editSettings.exposure).toBe(0.7)
    expect(images[2]!.editSettings.exposure).toBe(0.7)
    expect(toast.mock.calls[0]?.[0]).toMatchObject({ type: "success", title: "Settings synchronized" })
    expect(useAppStore.getState().ui.presetSyncOpen).toBe(false)
  })

  it("closes without syncing on Cancel", () => {
    load("a", ["a", "b"])
    useAppStore.getState().ui.setPresetSyncOpen(true)
    renderFooter()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(useAppStore.getState().ui.presetSyncOpen).toBe(false)
    expect(toast).not.toHaveBeenCalled()
  })

  it("does not run the apply handler when it cannot (disabled button stays inert)", () => {
    load("a", ["a", "b"])
    usePresetSyncStore.setState({ checked: [] })
    renderFooter()
    fireEvent.click(screen.getByRole("button", { name: "Sync 1 photo" }))
    expect(toast).not.toHaveBeenCalled()
  })
})
