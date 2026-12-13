import { describe, it, expect, afterEach, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { AnnouncerRegions } from "@/shared/components/a11y/Announcer"
import { announce, resetAnnouncer } from "@/shared/components/a11y/services/announcer.service"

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
    vi.useFakeTimers()
    act(() => announce("Photo rated"))
    const first = screen.getByRole("status").textContent
    act(() => void vi.advanceTimersByTime(300))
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

  it("debounces repeated polite updates to one per ~250 ms (latest wins) but never delays an error", () => {
    vi.useFakeTimers()
    render(<AnnouncerRegions />)
    act(() => announce("Exposure +0.10"))
    act(() => announce("Exposure +0.20"))
    act(() => announce("Exposure +0.30"))
    expect(screen.getByRole("status")).toHaveTextContent("Exposure +0.10")
    act(() => void vi.advanceTimersByTime(260))
    expect(screen.getByRole("status")).toHaveTextContent("Exposure +0.30")
    act(() => announce("Export failed", "assertive"))
    expect(screen.getByRole("alert")).toHaveTextContent("Export failed")
  })
})
