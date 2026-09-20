import { describe, it, expect, afterEach, beforeEach, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { dismissToast, toast, Toaster } from "../toast"

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("Toaster (CSS animations instead of framer-motion)", () => {
  it("shows a toast, keeps it for its exit animation after dismissal, then removes it", () => {
    render(<Toaster />)
    let id = 0
    act(() => void (id = toast({ title: "Saved", duration: 0 })))
    const card = screen.getByText("Saved").closest("[data-toast-id]")!
    expect(card.className).toContain("animate-toast-in")

    act(() => dismissToast(id))
    expect(screen.getByText("Saved").closest("[data-toast-id]")!.className).toContain("animate-toast-out")
    act(() => void vi.advanceTimersByTime(250))
    expect(screen.queryByText("Saved")).toBeNull()
  })

  it("auto-dismisses after its duration", () => {
    render(<Toaster />)
    act(() => void toast({ title: "Copied", duration: 1000 }))
    expect(screen.getByText("Copied")).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(1100))
    act(() => void vi.advanceTimersByTime(250)) // its exit animation
    expect(screen.queryByText("Copied")).toBeNull()
  })
})
