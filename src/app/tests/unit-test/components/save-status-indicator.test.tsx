/** The phone top bar's save / running-operation slot (UID §8.2). */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { act, cleanup, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { advanceTimers } from "@/test/wait"
import { SaveStatusIndicator } from "../../../router/layouts/navbar/SaveStatusIndicator"

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const slot = () => screen.getByRole("status")

describe("SaveStatusIndicator", () => {
  it("shows nothing while idle", () => {
    render(<SaveStatusIndicator />)
    expect(slot().textContent).toBe("")
  })

  it("shows Saving while a save runs and the failure text when it fails", () => {
    render(<SaveStatusIndicator />)
    act(() => useAppStore.getState().status.setDbSaveStatus("saving"))
    expect(slot().textContent).toBe("Saving…")
    act(() => useAppStore.getState().status.setDbSaveStatus("error"))
    expect(slot().textContent).toBe("Save failed")
  })

  it("spells Saved out for a moment, then shrinks to just the check", async () => {
    vi.useFakeTimers()
    render(<SaveStatusIndicator />)
    act(() => useAppStore.getState().status.setDbSaveStatus("saved"))
    const word = () => screen.getByText("Saved")
    expect(word().className).toContain("opacity-100")
    await act(async () => {
      await advanceTimers(2500)
    })
    expect(word().className).toContain("opacity-0")
  })

  it("clears the shrink timer when the status leaves Saved", () => {
    vi.useFakeTimers()
    const { unmount } = render(<SaveStatusIndicator />)
    act(() => useAppStore.getState().status.setDbSaveStatus("saved"))
    act(() => useAppStore.getState().status.setDbSaveStatus("saving"))
    expect(slot().textContent).toBe("Saving…")
    unmount()
    // The shrink timer was cleared when the status left "saved" and nothing is left pending after unmount.
    expect(vi.getTimerCount()).toBe(0)
  })

  it("a running operation wins over the save state, with its label and rounded percentage", () => {
    render(<SaveStatusIndicator />)
    act(() => {
      const { status } = useAppStore.getState()
      status.setDbSaveStatus("saving")
      status.startOperation("exp", "Exporting")
      status.updateOperation("exp", 41.6)
    })
    expect(slot().textContent).toContain("Exporting")
    expect(slot().textContent).toContain("42%")
    expect(slot().textContent).not.toContain("Saving")
  })

  it("leaves the percentage out for an operation without a known progress", () => {
    render(<SaveStatusIndicator />)
    act(() => {
      const { status } = useAppStore.getState()
      status.startOperation("imp", "Importing")
      status.updateOperation("imp", -1)
    })
    expect(slot().textContent).toBe("Importing")
  })
})
