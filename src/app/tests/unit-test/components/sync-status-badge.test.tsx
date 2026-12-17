/** The badge a thumbnail shows while its synced edit is waiting, applying, done or failed. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, render, screen } from "@testing-library/react"
import { SyncStatusBadge } from "@/shared/components/sync-status"
import { useSyncRefreshStore } from "@/shared/services/processing"

beforeEach(() => useSyncRefreshStore.setState({ status: {} }))
afterEach(cleanup)

const set = (status: "pending" | "working" | "done" | "failed" | null) =>
  act(() => useSyncRefreshStore.getState().set(["a"], status))

describe("SyncStatusBadge", () => {
  it("renders nothing for a photo with no sync status", () => {
    const { container } = render(<SyncStatusBadge imageId="a" />)
    expect(container.firstChild).toBeNull()
  })

  it("names each state in words, with an icon, and clears when the status goes away", () => {
    render(<SyncStatusBadge imageId="a" />)
    const cases = [
      ["pending", "Waiting to sync"],
      ["done", "Synced"],
      ["failed", "Sync failed"]
    ] as const
    for (const [status, text] of cases) {
      set(status)
      const badge = screen.getByRole("status")
      expect(badge.textContent).toBe(text)
      expect(badge.getAttribute("title")).toBe(text)
      expect(badge.querySelector("svg")).not.toBeNull()
    }
    set(null)
    expect(screen.queryByRole("status")).toBeNull()
  })

  it("shows a spinner while the sync is being applied", () => {
    set("working")
    render(<SyncStatusBadge imageId="a" />)
    const badge = screen.getByRole("status")
    expect(badge.textContent).toBe("Applying sync…")
    expect(badge.querySelector("svg")).toBeNull()
  })

  it("is only the icon, still named, on a compact (filmstrip) cell", () => {
    set("done")
    render(<SyncStatusBadge imageId="a" compact />)
    const badge = screen.getByRole("status", { name: "Synced" })
    expect(badge.textContent).toBe("")
    expect(badge.querySelector("svg")).not.toBeNull()
  })

  it("ignores another photo's status", () => {
    act(() => useSyncRefreshStore.getState().set(["b"], "done"))
    const { container } = render(<SyncStatusBadge imageId="a" />)
    expect(container.firstChild).toBeNull()
  })
})
