/** The edit history list: undo/redo, jumping to a past state and the hover preview of any state. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"

const renderSettingsPreview = vi.fn(async (..._a: unknown[]) => "data:image/jpeg;base64,AAAA" as string | null)
await mockModule("@/shared/services/catalog", real => ({
  ...real,
  renderSettingsPreview: (...a: unknown[]) => renderSettingsPreview(...a)
}))

const { HistoryPanel } = await import("../../components/HistoryPanel")
const { timeOf } = await import("../../helpers/history-panel.helpers")
const { MAX_DISPLAYED } = await import("../../constants")
const { useEditorStore } = await import("../../../../stores")

const ed = () => useEditorStore.getState()
const record = () => useAppStore.getState().catalog.images[0]
/** Three committed edits: exposure 1, 2, 3. */
function editThreeTimes(): void {
  ed().openInEditor("a")
  for (const [i, label] of ["First edit", "Second edit", "Third edit"].entries()) {
    ed().setAdjustment("exposure", i + 1)
    ed().commitHistory(label)
  }
}
const rowButton = (name: string) => screen.getByText(name).closest("button") as HTMLButtonElement
const rowOf = (name: string) => screen.getByText(name).closest("li") as HTMLLIElement

beforeEach(() => {
  renderSettingsPreview.mockClear()
  renderSettingsPreview.mockImplementation(async () => "data:image/jpeg;base64,AAAA")
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
})
afterEach(cleanup)

describe("timeOf", () => {
  it("formats a valid ISO time in the locale and is empty for an invalid one", () => {
    const iso = "2026-10-22T13:45:10.000Z"
    expect(timeOf(iso, "en-US")).toBe(new Date(iso).toLocaleTimeString("en-US"))
    expect(timeOf("not a date", "en-US")).toBe("")
  })
})

describe("HistoryPanel", () => {
  it("says no image is open when Develop has none", () => {
    render(<HistoryPanel />)
    expect(screen.getByText("No image open in Develop.")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("lists the states newest first, with Import last, and marks the current one", () => {
    editThreeTimes()
    render(<HistoryPanel showSnapshots={false} />)
    const rows = [...document.querySelectorAll("li")].map(li => li.querySelector("button span")?.textContent)
    expect(rows).toEqual(["Third edit", "Second edit", "First edit", "Import"])
    expect(rowButton("Third edit").getAttribute("aria-current")).toBe("true")
    expect(rowButton("Second edit").getAttribute("aria-current")).toBeNull()
    expect(screen.getByText("History")).toBeTruthy()
    expect(screen.queryByText("New snapshot")).toBeNull()
  })

  it("shows the Snapshots list below by default and drops the title bar when headless", () => {
    ed().openInEditor("a")
    const { unmount } = render(<HistoryPanel />)
    expect(screen.getByRole("button", { name: "New snapshot" })).toBeTruthy()
    unmount()
    render(<HistoryPanel headless showSnapshots={false} />)
    expect(screen.queryByText("History")).toBeNull()
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy()
  })

  it("disables Undo and Redo where there is nothing to go to", () => {
    ed().openInEditor("a")
    render(<HistoryPanel showSnapshots={false} />)
    expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole("button", { name: "Redo" }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("undoes and redoes through the buttons", () => {
    editThreeTimes()
    render(<HistoryPanel showSnapshots={false} />)
    expect((screen.getByRole("button", { name: "Redo" }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(record().historyIndex).toBe(1)
    expect(ed().editSettings.exposure).toBe(2)
    expect(rowButton("Second edit").getAttribute("aria-current")).toBe("true")
    fireEvent.click(screen.getByRole("button", { name: "Redo" }))
    expect(record().historyIndex).toBe(2)
    expect(ed().editSettings.exposure).toBe(3)
  })

  it("jumps to a past state, and back to the import, when its row is chosen", () => {
    editThreeTimes()
    render(<HistoryPanel showSnapshots={false} />)
    fireEvent.click(rowButton("First edit"))
    expect(record().historyIndex).toBe(0)
    expect(ed().editSettings.exposure).toBe(1)
    fireEvent.click(rowButton("Import"))
    expect(record().historyIndex).toBe(-1)
    expect(ed().editSettings.exposure).toBe(0)
    expect(rowButton("Import").getAttribute("aria-current")).toBe("true")
    expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("shows at most the newest 200 states", () => {
    ed().openInEditor("a")
    for (let i = 0; i < MAX_DISPLAYED + 5; i++) {
      ed().setAdjustment("exposure", (i % 9) - 4)
      ed().commitHistory(`Edit ${i}`)
    }
    render(<HistoryPanel showSnapshots={false} />)
    const rows = [...document.querySelectorAll("li")]
    expect(rows).toHaveLength(MAX_DISPLAYED + 1)
    expect(rows[0].textContent).toContain(`Edit ${MAX_DISPLAYED + 4}`)
    expect(screen.queryByText("Edit 0")).toBeNull()
  })
})

describe("HistoryPanel hover preview", () => {
  it("invites a hover, then renders the hovered state from its own settings and names it", async () => {
    editThreeTimes()
    render(<HistoryPanel showSnapshots={false} />)
    expect(screen.getByText("Hover a state to preview")).toBeTruthy()
    fireEvent.mouseEnter(rowOf("Second edit"))
    expect(screen.getByText("Rendering preview…")).toBeTruthy()
    await waitFor(() => expect(document.querySelector("img")?.getAttribute("src")).toContain("data:image/jpeg"))
    const [image, settings] = renderSettingsPreview.mock.calls[0] as [{ id: string }, { exposure: number }]
    expect([image.id, settings.exposure]).toEqual(["a", 2])
    expect(screen.getAllByText("Second edit").length).toBeGreaterThan(1)
  })

  it("clears the preview when the pointer leaves and reuses a rendered one on return", async () => {
    editThreeTimes()
    render(<HistoryPanel showSnapshots={false} />)
    const row = rowOf("First edit")
    fireEvent.mouseEnter(row)
    await waitFor(() => expect(document.querySelector("img")).toBeTruthy())
    fireEvent.mouseLeave(row)
    await waitFor(() => expect(document.querySelector("img")).toBeNull())
    expect(screen.getByText("Hover a state to preview")).toBeTruthy()
    fireEvent.mouseEnter(row)
    await waitFor(() => expect(document.querySelector("img")).toBeTruthy())
    expect(renderSettingsPreview).toHaveBeenCalledTimes(1)
  })

  it("keeps the placeholder when the render yields nothing", async () => {
    renderSettingsPreview.mockImplementation(async () => null)
    editThreeTimes()
    render(<HistoryPanel showSnapshots={false} />)
    fireEvent.mouseEnter(rowOf("First edit"))
    await waitFor(() => expect(renderSettingsPreview).toHaveBeenCalled())
    await Promise.resolve()
    expect(document.querySelector("img")).toBeNull()
    expect(screen.getByText("Rendering preview…")).toBeTruthy()
  })

  it("aborts a render still running when the pointer moves to another state or the panel closes", async () => {
    renderSettingsPreview.mockImplementation(() => new Promise<string | null>(() => {}))
    editThreeTimes()
    const { unmount } = render(<HistoryPanel showSnapshots={false} />)
    fireEvent.mouseEnter(rowOf("First edit"))
    await waitFor(() => expect(renderSettingsPreview).toHaveBeenCalledTimes(1))
    const first = renderSettingsPreview.mock.calls[0][4] as AbortSignal
    expect(first.aborted).toBe(false)
    fireEvent.mouseEnter(rowOf("Second edit"))
    await waitFor(() => expect(renderSettingsPreview).toHaveBeenCalledTimes(2))
    expect(first.aborted).toBe(true)
    const second = renderSettingsPreview.mock.calls[1][4] as AbortSignal
    unmount()
    expect(second.aborted).toBe(true)
  })
})
