/** The export dialog page: opens from the app store flag, shows the batch, and closes on Cancel. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"

await mockModule("@/features/export/services", async real => ({
  ...real,
  getLastExportSettings: async () => null,
  getLastExportFolder: async () => null
}))

import { useAppStore } from "@/app/stores"
import { ExportDialog } from "@/features/export/pages/ExportPage"

beforeEach(() => resetStore(["a", "b"]))
afterEach(cleanup)

describe("ExportDialog page", () => {
  it("renders nothing while the export flag is off", () => {
    render(<ExportDialog />)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("opens with the store flag, titled Export, and counts the selected photos", async () => {
    useAppStore.setState(s => ({ catalog: { ...s.catalog, selectedImageIds: ["a", "b"] } }))
    render(<ExportDialog />)
    act(() => useAppStore.getState().ui.setExportDialogOpen(true))
    const dialog = await screen.findByRole("dialog")
    expect(dialog.textContent).toContain("2 photos")
    expect(screen.getByRole("heading", { name: "Export" })).toBeInTheDocument()
  })

  it("Cancel closes the dialog through the store", async () => {
    useAppStore.setState(s => ({ catalog: { ...s.catalog, selectedImageIds: ["a"] } }))
    act(() => useAppStore.getState().ui.setExportDialogOpen(true))
    render(<ExportDialog />)
    await screen.findByRole("dialog")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(useAppStore.getState().ui.exportDialogOpen).toBe(false)
    await act(async () => {})
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
