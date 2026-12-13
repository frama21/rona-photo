import { describe, it, expect, afterEach, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Router } from "wouter"
import { memoryLocation } from "wouter/memory-location"
import { RouteErrorBoundary } from "../../providers/RouteErrorBoundary"
import { recentErrors, clearErrorLog } from "@/shared/services/error-log.service"

afterEach(() => {
  cleanup()
  clearErrorLog()
  vi.restoreAllMocks()
})

let broken = true
const Screen = ({ message }: { message: string }) => {
  if (broken) throw new Error(message)
  return <p>screen ok</p>
}

describe("RouteErrorBoundary", () => {
  it("keeps the rest alive, logs, and Try again retries the screen", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    broken = true
    render(
      <>
        <nav>navbar</nav>
        <RouteErrorBoundary>
          <Screen message="bad data" />
        </RouteErrorBoundary>
      </>
    )
    expect(screen.getByText("navbar")).toBeInTheDocument()
    expect(screen.getByRole("alert")).toBeInTheDocument()
    expect(recentErrors()[0]).toContain("bad data")
    broken = false
    fireEvent.click(screen.getByRole("button", { name: /try again/i }))
    expect(screen.getByText("screen ok")).toBeInTheDocument()
  })

  it("offers only Reload for a failed lazy chunk", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    broken = true
    render(
      <RouteErrorBoundary>
        <Screen message="Failed to fetch dynamically imported module: /assets/x.js" />
      </RouteErrorBoundary>
    )
    expect(screen.queryByRole("button", { name: /try again/i })).toBeNull()
    expect(screen.getByRole("button", { name: /reload/i })).toBeInTheDocument()
  })

  it("resets on navigation", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    broken = true
    const { navigate, hook } = memoryLocation({ path: "/a" })
    render(
      <Router hook={hook}>
        <RouteErrorBoundary>
          <Screen message="boom" />
        </RouteErrorBoundary>
      </Router>
    )
    expect(screen.getByRole("alert")).toBeInTheDocument()
    broken = false
    act(() => navigate("/b"))
    expect(screen.getByText("screen ok")).toBeInTheDocument()
  })
})
