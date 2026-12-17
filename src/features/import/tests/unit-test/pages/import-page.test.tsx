/** The Import dialog page: composes the parts, opens from the app store and closes through setImportOpen. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { ImportDialog } from "@/features/import/pages/ImportPage"
import { useImportStore } from "@/features/import/stores"

beforeEach(() => {
  resetStore()
  useImportStore.setState(useImportStore.getInitialState(), true)
})
afterEach(cleanup)

describe("ImportDialog page", () => {
  it("renders nothing while the dialog is closed", () => {
    render(<ImportDialog />)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("opens with every part: header, drop zone, options, staged row and footer", async () => {
    render(<ImportDialog />)
    act(() => useAppStore.getState().ui.setImportDialogOpen(true))
    const dialog = await screen.findByRole("dialog")
    expect(dialog.textContent).toContain("Import photos")
    expect(screen.getByRole("group", { name: /Drop photos or folders here/ })).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Include subfolders" })).toBeInTheDocument()
    expect(screen.getByText("0 photos ready to import")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Import" })).toBeInTheDocument()
    // a project is open, so there is no notice to create one
    expect(screen.queryByText("No project is open. Create one to start importing.")).toBeNull()
  })

  it("offers to create a project when none is open", async () => {
    act(() => useAppStore.getState().catalog.closeProject())
    act(() => useAppStore.getState().ui.setImportDialogOpen(true))
    render(<ImportDialog />)
    expect(await screen.findByRole("button", { name: "Create project" })).toBeInTheDocument()
  })

  it("closing the dialog clears what was staged", async () => {
    act(() => {
      useAppStore.getState().ui.setImportDialogOpen(true)
      useImportStore.getState().addFiles([{ file: new File(["x"], "a.jpg"), relativePath: "a.jpg" }])
    })
    render(<ImportDialog />)
    await screen.findByRole("dialog")
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    await act(async () => {})
    expect(useAppStore.getState().ui.importDialogOpen).toBe(false)
    expect(useImportStore.getState().files).toEqual([])
  })
})
