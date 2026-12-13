import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { makeImageRecord } from "../../../../../tests/factories"
import { SyncSettingsDialog } from "../../pages/PresetSyncPage"

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useAppStore.setState(s => {
    s.catalog.images = [makeImageRecord("a"), makeImageRecord("b")]
    s.catalog.images[0].editSettings.exposure = 1.2
    s.catalog.images[0].editSettings.crop.enabled = true
    s.catalog.activeImageId = "a"
    s.catalog.selectedImageIds = ["a", "b"]
  })
})
afterEach(cleanup)

describe("SyncSettingsDialog", () => {
  it("shows the source and target count, and Sync copies the ticked panels then closes", async () => {
    render(<SyncSettingsDialog />)
    act(() => useAppStore.getState().ui.openModal("preset-sync"))
    const dialog = await screen.findByRole("dialog")
    expect(dialog.textContent).toContain("a.jpg")
    const syncButton = screen.getByRole("button", { name: /sync 1/i })
    act(() => syncButton.click())
    const b = useAppStore.getState().catalog.images[1]
    expect(b.editSettings.exposure).toBe(1.2)
    expect(b.editSettings.crop.enabled).toBe(false) // crop is unticked by default
    expect(useAppStore.getState().ui.presetSyncOpen).toBe(false)
  })
})
