/** Hovering (or focusing) a snapshot previews it from its own settings and masks, once (ADR-0030). */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react"
import { act } from "react"
import { resetStore } from "../../../../../tests/store-test-utils"
import { createDefaultEditSettings } from "@/shared/entities/edit-settings"

const renderSettingsPreview = vi.fn(async (..._a: unknown[]) => "data:image/jpeg;base64,AAAA" as string | null)
vi.mock("@/shared/services/catalog", async importOriginal => ({
  ...(await importOriginal<object>()),
  renderSettingsPreview: (...a: unknown[]) => renderSettingsPreview(...a)
}))

import { SnapshotsList } from "../../components/history/components/SnapshotsList"
import { useEditorStore } from "../../stores/editor.store"

const settings = createDefaultEditSettings()
settings.exposure = 0.7
const masks = [{ id: "m1", kind: "radial" }]

beforeEach(() => {
  renderSettingsPreview.mockClear()
  const store = resetStore(["a"])
  store.setState(s => {
    s.catalog.images[0].snapshots = [
      { id: "s1", name: "Before", createdAt: "2026-10-22T00:00:00.000Z", settings, masks: masks as never },
      { id: "s2", name: "After", createdAt: "2026-10-22T00:00:00.000Z", settings, masks: [] }
    ]
  })
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useEditorStore.getState().openInEditor("a")
})
afterEach(cleanup)

describe("SnapshotsList preview", () => {
  it("asks for the snapshot's own settings and masks and shows the result", async () => {
    render(<SnapshotsList />)
    expect(screen.getByText("Hover a snapshot to preview")).toBeTruthy()

    fireEvent.mouseEnter(screen.getByText("Before").closest("li")!)
    await waitFor(() => expect(document.querySelector("img")?.getAttribute("src")).toContain("data:image/jpeg"))
    const [, usedSettings, usedMasks] = renderSettingsPreview.mock.calls[0]
    expect(usedSettings).toBe(settings)
    expect(usedMasks).toBe(masks)
  })

  it("renders a snapshot once: coming back to it uses the cached preview", async () => {
    render(<SnapshotsList />)
    const row = screen.getByText("Before").closest("li")!
    fireEvent.mouseEnter(row)
    await waitFor(() => expect(document.querySelector("img")).toBeTruthy())
    act(() => void fireEvent.mouseLeave(row))
    fireEvent.mouseEnter(row)
    await waitFor(() => expect(document.querySelector("img")).toBeTruthy())
    expect(renderSettingsPreview).toHaveBeenCalledTimes(1)
  })

  it("previews on a tap of the name (a touch screen has no hover)", async () => {
    render(<SnapshotsList />)
    fireEvent.click(screen.getByText("Before"))
    await waitFor(() => expect(document.querySelector("img")).toBeTruthy())
    expect(renderSettingsPreview).toHaveBeenCalledTimes(1)
  })

  it("previews on keyboard focus too, and clears when the pointer leaves", async () => {
    render(<SnapshotsList />)
    const row = screen.getByText("After").closest("li")!
    fireEvent.focus(row)
    await waitFor(() => expect(document.querySelector("img")).toBeTruthy())
    fireEvent.mouseLeave(row)
    await waitFor(() => expect(document.querySelector("img")).toBeNull())
  })
})
