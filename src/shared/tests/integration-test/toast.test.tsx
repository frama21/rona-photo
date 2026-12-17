import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { clearErrorLog, recentErrors } from "@/shared/services"
import { Toaster } from "@/shared/components/ui/Toast"
import { dismissToast, toast } from "@/shared/components/ui/services/toast.service"

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  clearErrorLog()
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

  it("removes a leaving toast even when another toast appears or leaves during its exit animation", () => {
    render(<Toaster />)
    let first = 0
    let second = 0
    act(() => void (first = toast({ title: "First", duration: 0 })))
    act(() => void (second = toast({ title: "Second", duration: 0 })))
    act(() => dismissToast(first))
    act(() => void vi.advanceTimersByTime(100))
    act(() => dismissToast(second))
    act(() => void vi.advanceTimersByTime(250))
    expect(screen.queryByText("First")).toBeNull()
    expect(screen.queryByText("Second")).toBeNull()
  })

  it("auto-dismisses after its duration", () => {
    render(<Toaster />)
    act(() => void toast({ title: "Copied", duration: 1000 }))
    expect(screen.getByText("Copied")).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(1100))
    act(() => void vi.advanceTimersByTime(250)) // its exit animation
    expect(screen.queryByText("Copied")).toBeNull()
  })

  it("an error toast never auto-dismisses, even with a duration; only its close button removes it", () => {
    render(<Toaster />)
    act(() => void toast({ type: "error", title: "Export failed", duration: 1000 }))
    act(() => void vi.advanceTimersByTime(60_000))
    expect(screen.getByText("Export failed")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /dismiss/i }))
    act(() => void vi.advanceTimersByTime(250))
    expect(screen.queryByText("Export failed")).toBeNull()
  })

  it("an action button runs its handler once and dismisses the toast (the PWA 'Update now')", () => {
    const onClick = vi.fn()
    render(<Toaster />)
    act(() => void toast({ title: "Update ready", duration: 0, action: { label: "Update now", onClick } }))
    act(() => screen.getByRole("button", { name: "Update now" }).click())
    expect(onClick).toHaveBeenCalledTimes(1)
    act(() => void vi.advanceTimersByTime(250))
    expect(screen.queryByText("Update ready")).toBeNull()
  })

  it('records an error toast for "Copy diagnostics" (SRS-FTR-040), but not a success/info/warning one', () => {
    act(() => void toast({ type: "error", title: "Import failed", description: "disk full", duration: 0 }))
    expect(recentErrors()).toEqual(["Import failed: disk full"])
    act(() => void toast({ type: "success", title: "Saved", duration: 0 }))
    expect(recentErrors()).toEqual(["Import failed: disk full"])
  })

  it("pauses its countdown while hovered and restarts it on leave (WCAG 2.2.1)", () => {
    render(<Toaster />)
    act(() => void toast({ title: "Hover me", duration: 1000 }))
    const card = screen.getByText("Hover me").closest("[data-toast-id]")!
    fireEvent.mouseEnter(card)
    act(() => void vi.advanceTimersByTime(5000))
    expect(screen.getByText("Hover me")).toBeInTheDocument()
    fireEvent.mouseLeave(card)
    act(() => void vi.advanceTimersByTime(1100))
    act(() => void vi.advanceTimersByTime(250))
    expect(screen.queryByText("Hover me")).toBeNull()
  })

  it("shows an identical toast once, and puts errors in the assertive live region and the rest in the polite one", () => {
    render(<Toaster />)
    let a = 0
    let b = 0
    act(() => void (a = toast({ title: "Twice", duration: 0 })))
    act(() => void (b = toast({ title: "Twice", duration: 0 })))
    expect(b).toBe(a)
    expect(screen.getAllByText("Twice")).toHaveLength(1)
    act(() => void toast({ type: "error", title: "Broke", description: "disk full", duration: 0 }))
    expect(screen.getByText("Broke").closest("[aria-live]")).toHaveAttribute("aria-live", "assertive")
    expect(screen.getByText("Twice").closest("[aria-live]")).toHaveAttribute("aria-live", "polite")
  })
})
