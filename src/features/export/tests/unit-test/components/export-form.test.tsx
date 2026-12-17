/** The export dialog as a whole: header, settings view, watermark editor round trip, and what Export does. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../../test/store-test-utils"

const ensureDestinationAccess = vi.fn<(kind: string, folder: unknown) => Promise<unknown>>(async () => null)
await mockModule("@/features/export/services", async original => ({
  ...original,
  canPickExportFolder: () => false,
  getLastExportFolder: async () => null,
  getLastExportSettings: async () => null,
  ensureDestinationAccess
}))
await mockModule("@/shared/services/catalog", async original => ({ ...original, useThumbnail: () => null }))
const executeExport = vi.fn(async () => undefined)
await mockModule("@/features/export/helpers/execute-export.helpers", async original => ({
  ...original,
  executeExport
}))

import { useAppStore } from "@/app/stores"
import { ExportDialog } from "../../../pages/ExportPage"

const ui = () => useAppStore.getState().ui

beforeEach(() => {
  vi.clearAllMocks()
  ensureDestinationAccess.mockResolvedValue(null)
  resetStore(["a", "b"])
  act(() => ui().setExportDialogOpen(true))
})
afterEach(cleanup)

describe("ExportDialog", () => {
  it("names the photo and puts focus on the title, not on a button", () => {
    render(<ExportDialog />)
    const title = screen.getByRole("heading", { name: "Export" })
    expect(document.activeElement === title).toBe(true)
    expect(screen.getByText("1 photo, a.jpg")).toBeInTheDocument()
  })

  it("counts the selected photos", () => {
    act(() => useAppStore.setState(s => void (s.catalog.selectedImageIds = ["a", "b"])))
    render(<ExportDialog />)
    expect(screen.getByText("2 photos", { selector: "p" })).toBeInTheDocument()
  })

  it("exports the photos to the chosen destination and closes the dialog", async () => {
    render(<ExportDialog />)
    fireEvent.click(screen.getByRole("button", { name: "Export" }))
    await waitFor(() => expect(executeExport).toHaveBeenCalledTimes(1))
    expect(ensureDestinationAccess).toHaveBeenCalledWith("downloads", null)
    const [records, settings, destination] = executeExport.mock.calls[0] as unknown as [
      Array<{ id: string }>,
      { format: string },
      unknown
    ]
    expect(records.map(r => r.id)).toEqual(["a"])
    expect(settings.format).toBe("jpeg")
    expect(destination).toEqual({ kind: "downloads", directory: null })
    expect(ui().exportDialogOpen).toBe(false)
  })

  it("stays open and exports nothing when the destination is refused", async () => {
    ensureDestinationAccess.mockResolvedValue(false)
    render(<ExportDialog />)
    fireEvent.click(screen.getByRole("button", { name: "Export" }))
    await waitFor(() => expect(ensureDestinationAccess).toHaveBeenCalled())
    await act(async () => void (await Promise.resolve()))
    expect(executeExport).not.toHaveBeenCalled()
    expect(ui().exportDialogOpen).toBe(true)
    expect(screen.getByRole("button", { name: "Export" }).getAttribute("aria-busy")).not.toBe("true")
  })

  it("ignores a second click while the destination is still being asked for", async () => {
    let grant!: (v: unknown) => void
    ensureDestinationAccess.mockImplementation(() => new Promise(res => (grant = res)))
    render(<ExportDialog />)
    const button = screen.getByRole("button", { name: "Export" })
    fireEvent.click(button)
    await waitFor(() => expect(button.getAttribute("aria-busy")).toBe("true"))
    fireEvent.click(button)
    expect(ensureDestinationAccess).toHaveBeenCalledTimes(1)
    await act(async () => grant(null))
    expect(executeExport).toHaveBeenCalledTimes(1)
  })

  it("does nothing when no photo is selected", () => {
    act(() =>
      useAppStore.setState(s => void ((s.catalog.selectedImageIds = []), (s.catalog.activeImageId = null)))
    )
    render(<ExportDialog />)
    expect(screen.getByRole("button", { name: "Export" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Export" }))
    expect(ensureDestinationAccess).not.toHaveBeenCalled()
  })

  it("closes with Cancel", () => {
    render(<ExportDialog />)
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(ui().exportDialogOpen).toBe(false)
  })

  it("opens the watermark editor, and coming back puts focus on the Edit button that opened it", async () => {
    render(<ExportDialog />)
    fireEvent.click(screen.getByRole("switch", { name: "Watermark" }))
    fireEvent.click(screen.getByRole("button", { name: "Edit the watermark" }))
    const back = await screen.findByRole("button", { name: "Back" })
    expect(screen.queryByRole("button", { name: "Preset" })).toBeNull()
    fireEvent.click(back)
    const edit = await screen.findByRole("button", { name: "Edit the watermark" })
    expect(document.activeElement === edit).toBe(true)
  })

  it("edits the file name template from the main view and shows the new preview", () => {
    render(<ExportDialog />)
    fireEvent.change(screen.getByRole("textbox", { name: "File name" }), { target: { value: "shot-{Sequence}" } })
    expect(screen.getByText(/^shot-\d+\.jpg$/)).toBeInTheDocument()
  })
})
