/** The desktop status bar (UID §5.2, §13.1): activity at the left, storage and counts at the right. */
import { describe, it, expect, afterEach, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"

let backend: "opfs" | "idb" = "opfs"
await mockModule("@/core/storage/services", () => ({ storageBackend: () => backend }))

import { useAppStore } from "@/app/stores"
import { resetStore } from "@/test/store-test-utils"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import { StatusBar } from "../../../router/layouts/status-bar/StatusBar"

beforeEach(() => {
  backend = "opfs"
  resetStore(["a", "b", "c"])
})
afterEach(() => {
  cleanup()
  getSnapshot().forEach(i => dismissToast(i.id))
})

const bar = () => screen.getByRole("contentinfo", { hidden: true })
const activity = () => screen.getByRole("status", { hidden: true })

describe("StatusBar", () => {
  it("is labelled, says Ready when idle and counts the visible photos", () => {
    render(<StatusBar />)
    expect(bar().getAttribute("aria-label")).toBe("Status bar")
    expect(activity().textContent).toBe("Ready")
    expect(bar().textContent).toContain("3 photos")
    expect(bar().textContent).not.toContain("selected")
  })

  it("names the storage backend, and the selection count once photos are selected", () => {
    render(<StatusBar />)
    expect(bar().textContent).toContain("OPFS")
    cleanup()
    backend = "idb"
    render(<StatusBar />)
    expect(screen.getByText("IndexedDB")).toBeTruthy()
    act(() => useAppStore.getState().catalog.selectAll(["a", "b"]))
    expect(bar().textContent).toContain("2 selected")
  })

  it("shows the save state: Saving, Saved and Save failed (the failure also toasts)", () => {
    render(<StatusBar />)
    act(() => useAppStore.getState().status.setDbSaveStatus("saving"))
    expect(activity().textContent).toBe("Saving…")
    act(() => useAppStore.getState().status.setDbSaveStatus("saved"))
    expect(activity().textContent).toBe("Saved")
    expect(getSnapshot()).toHaveLength(0)
    act(() => useAppStore.getState().status.setDbSaveStatus("error"))
    expect(activity().textContent).toBe("Save failed")
    expect(getSnapshot().map(i => i.title)).toEqual(["Save failed"])
  })

  it("a running operation replaces the save state, with its label and percentage", () => {
    render(<StatusBar />)
    act(() => {
      const { status } = useAppStore.getState()
      status.setDbSaveStatus("saving")
      status.startOperation("exp", "Exporting 3 photos")
      status.updateOperation("exp", 33.4)
    })
    expect(activity().textContent).toBe("Exporting 3 photos33%")
    expect(screen.queryByRole("button", { name: /cancel/i, hidden: true })).toBeNull()
  })

  it("hides the percentage when the progress is unknown", () => {
    render(<StatusBar />)
    act(() => {
      const { status } = useAppStore.getState()
      status.startOperation("imp", "Importing")
      status.updateOperation("imp", -1)
    })
    expect(activity().textContent).toBe("Importing")
  })

  it("a cancellable operation gets a Cancel button that cancels exactly that operation", () => {
    render(<StatusBar />)
    act(() => {
      const { status } = useAppStore.getState()
      status.startOperation("exp", "Exporting")
      status.markCancellable("exp")
    })
    fireEvent.click(screen.getByRole("button", { name: "Cancel Exporting", hidden: true }))
    const op = useAppStore.getState().status.operations[0]
    expect(op?.label).toBe("Cancelling…")
    expect(op?.cancellable).toBe(false)
  })
})
