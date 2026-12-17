/** Snapshots: create (dialog), restore and delete (confirmed), and the headless variant. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"

const renderSettingsPreview = vi.fn(async (..._a: unknown[]) => "data:image/jpeg;base64,AAAA" as string | null)
await mockModule("@/shared/services/catalog", real => ({
  ...real,
  renderSettingsPreview: (...a: unknown[]) => renderSettingsPreview(...a)
}))
const confirmDialog = vi.fn(async (_o: { title: string; destructive?: boolean }) => true)
await mockModule("@/shared/components/ui", real => ({ ...real, confirmDialog: (o: never) => confirmDialog(o) }))

const { SnapshotsList } = await import("../../components/SnapshotsList")
const { useEditorStore } = await import("../../../../stores")

const ed = () => useEditorStore.getState()
const snapshots = () => useAppStore.getState().catalog.images[0].snapshots
const seeded = (id: string, name: string, exposure: number) => {
  const settings = createDefaultEditSettings()
  settings.exposure = exposure
  return { id, name, createdAt: "2026-10-22T00:00:00.000Z", settings, masks: [] }
}

beforeEach(() => {
  renderSettingsPreview.mockClear()
  confirmDialog.mockClear()
  confirmDialog.mockImplementation(async () => true)
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
})
afterEach(cleanup)

const openDialog = () => fireEvent.click(screen.getByRole("button", { name: "New snapshot" }))
const nameField = () => screen.getByPlaceholderText("e.g. Before B&W conversion") as HTMLInputElement

describe("SnapshotsList empty", () => {
  it("says there are none yet and shows no preview pane", () => {
    render(<SnapshotsList />)
    expect(screen.getByText("No snapshots yet.")).toBeTruthy()
    expect(screen.queryByText("Hover a snapshot to preview")).toBeNull()
    expect(screen.getByText("Snapshots")).toBeTruthy()
  })

  it("drops the title when headless", () => {
    render(<SnapshotsList headless />)
    expect(screen.queryByText("Snapshots")).toBeNull()
    expect(screen.getByRole("button", { name: "New snapshot" })).toBeTruthy()
  })
})

describe("creating a snapshot", () => {
  it("opens a dialog whose Create stays disabled until a name is typed", () => {
    render(<SnapshotsList />)
    openDialog()
    expect(screen.getByText("Save the current edit state as a named snapshot.")).toBeTruthy()
    const create = screen.getByRole("button", { name: "Create" }) as HTMLButtonElement
    expect(create.disabled).toBe(true)
    fireEvent.change(nameField(), { target: { value: "   " } })
    expect(create.disabled).toBe(true)
    fireEvent.change(nameField(), { target: { value: "Before" } })
    expect(create.disabled).toBe(false)
  })

  it("saves the current edit under the trimmed name and closes the dialog", async () => {
    ed().setAdjustment("exposure", 1.5)
    render(<SnapshotsList />)
    openDialog()
    fireEvent.change(nameField(), { target: { value: "  Before  " } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    expect(snapshots().map(s => s.name)).toEqual(["Before"])
    expect(snapshots()[0].settings.exposure).toBe(1.5)
    await waitFor(() => expect(screen.queryByPlaceholderText("e.g. Before B&W conversion")).toBeNull())
    expect(screen.getByText("Hover a snapshot to preview")).toBeTruthy()
  })

  it("creates with the Enter key, but not from a blank name", async () => {
    render(<SnapshotsList />)
    openDialog()
    fireEvent.keyDown(nameField(), { key: "Enter" })
    expect(snapshots()).toHaveLength(0)
    fireEvent.change(nameField(), { target: { value: "By key" } })
    fireEvent.keyDown(nameField(), { key: "Enter" })
    expect(snapshots().map(s => s.name)).toEqual(["By key"])
    await waitFor(() => expect(screen.queryByPlaceholderText("e.g. Before B&W conversion")).toBeNull())
  })

  it("cancels without saving, and the next dialog starts with an empty name", async () => {
    render(<SnapshotsList />)
    openDialog()
    fireEvent.change(nameField(), { target: { value: "Draft" } })
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(snapshots()).toHaveLength(0)
    await waitFor(() => expect(screen.queryByPlaceholderText("e.g. Before B&W conversion")).toBeNull())
    openDialog()
    expect(nameField().value).toBe("")
  })
})

describe("restoring and deleting", () => {
  beforeEach(() => {
    useAppStore.setState(s => {
      s.catalog.images[0].snapshots = [seeded("s1", "Bright", 2), seeded("s2", "Dark", -2)]
    })
  })

  it("lists each snapshot with its date", () => {
    render(<SnapshotsList />)
    expect(screen.getByText("Bright")).toBeTruthy()
    expect(screen.getByText("Dark")).toBeTruthy()
    expect(screen.getAllByText(/2026/)).toHaveLength(2)
  })

  it("restores the snapshot's settings as one history step", () => {
    render(<SnapshotsList />)
    fireEvent.click(screen.getByRole("button", { name: "Restore snapshot Bright" }))
    expect(ed().editSettings.exposure).toBe(2)
    expect(useAppStore.getState().catalog.images[0].history.at(-1)?.label).toBe('Restored snapshot "Bright"')
  })

  it("asks first and deletes only when confirmed", async () => {
    confirmDialog.mockImplementationOnce(async () => false)
    render(<SnapshotsList />)
    fireEvent.click(screen.getByRole("button", { name: "Delete snapshot Dark" }))
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1))
    expect(confirmDialog.mock.calls[0][0]).toEqual({ title: 'Delete snapshot "Dark"?', destructive: true })
    await Promise.resolve()
    expect(snapshots().map(s => s.name)).toEqual(["Bright", "Dark"])

    fireEvent.click(screen.getByRole("button", { name: "Delete snapshot Dark" }))
    await waitFor(() => expect(snapshots().map(s => s.name)).toEqual(["Bright"]))
    expect(screen.queryByText("Dark")).toBeNull()
  })

  it("renders a snapshot again when a deleted one's id is reused", async () => {
    render(<SnapshotsList />)
    const row = () => document.querySelectorAll("li")[1]
    fireEvent.mouseEnter(row())
    await waitFor(() => expect(document.querySelector("img")).toBeTruthy())
    fireEvent.mouseLeave(row())
    fireEvent.click(screen.getByRole("button", { name: "Delete snapshot Dark" }))
    await waitFor(() => expect(snapshots()).toHaveLength(1))
    act(() => useAppStore.setState(s => void s.catalog.images[0].snapshots.push(seeded("s2", "Dark again", 0))))
    expect(document.querySelectorAll("li")).toHaveLength(2)
    fireEvent.mouseEnter(row())
    await waitFor(() => expect(renderSettingsPreview).toHaveBeenCalledTimes(2))
  })
})
