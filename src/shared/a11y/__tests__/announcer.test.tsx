import { describe, it, expect, afterEach, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { announce, AnnouncerRegions, resetAnnouncer } from "../announcer"

afterEach(() => {
  cleanup()
  resetAnnouncer()
  vi.useRealTimers()
})

describe("announcer", () => {
  it("renders polite and assertive live regions and routes messages to them", () => {
    render(<AnnouncerRegions />)
    act(() => announce("Saved"))
    act(() => announce("Export failed", "assertive"))
    expect(screen.getByRole("status")).toHaveTextContent("Saved")
    expect(screen.getByRole("alert")).toHaveTextContent("Export failed")
  })

  it("re-announces an identical message by changing the text node", () => {
    render(<AnnouncerRegions />)
    act(() => announce("Photo rated"))
    const first = screen.getByRole("status").textContent
    act(() => announce("Photo rated"))
    expect(screen.getByRole("status").textContent).not.toBe(first)
    expect(screen.getByRole("status").textContent?.replace("​", "")).toBe("Photo rated")
  })

  it("clears a message after a while so stale text does not accumulate", () => {
    vi.useFakeTimers()
    render(<AnnouncerRegions />)
    act(() => announce("Copied"))
    act(() => void vi.advanceTimersByTime(5001))
    expect(screen.getByRole("status")).toHaveTextContent("")
  })
})
