import { describe, it, expect, afterEach, vi } from "bun:test"
import { cleanup, render, screen } from "@testing-library/react"
import { GlobalErrorBoundary } from "../../providers"
import { useAppStore } from "@/app/stores"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"

afterEach(() => {
  cleanup()
  getSnapshot().forEach(i => dismissToast(i.id))
  vi.restoreAllMocks()
})

const Boom = ({ message }: { message: string }): never => {
  throw new Error(message)
}

describe("GlobalErrorBoundary", () => {
  it("offers Try again for a render error, and only Reload for a lazy chunk that failed to load", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    render(
      <GlobalErrorBoundary>
        <Boom message="bad data" />
      </GlobalErrorBoundary>
    )
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument()
    cleanup()
    render(
      <GlobalErrorBoundary>
        <Boom message="Failed to fetch dynamically imported module: /assets/x.js" />
      </GlobalErrorBoundary>
    )
    expect(screen.queryByRole("button", { name: /try again/i })).toBeNull()
    expect(screen.getByRole("button", { name: /reload/i })).toBeInTheDocument()
  })

  it("with a fallback, a part failing is toasted and the rest of the app keeps rendering", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    render(
      <>
        <p>still here</p>
        <GlobalErrorBoundary fallback={null}>
          <Boom message="modal crashed" />
        </GlobalErrorBoundary>
      </>
    )
    expect(screen.getByText("still here")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /reload/i })).toBeNull()
    expect(getSnapshot().map(i => i.description)).toEqual(["modal crashed"])
  })

  it("claims the edits are saved only when the last project write succeeded", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const note = () => screen.getByText(/bad data/).textContent ?? ""
    const saved = () => useAppStore.getState().status.setDbSaveStatus("saved")
    saved()
    render(
      <GlobalErrorBoundary>
        <Boom message="bad data" />
      </GlobalErrorBoundary>
    )
    expect(note()).toContain("saved locally")
    cleanup()
    useAppStore.getState().status.setDbSaveStatus("error")
    render(
      <GlobalErrorBoundary>
        <Boom message="bad data" />
      </GlobalErrorBoundary>
    )
    expect(note()).toContain("may not have been saved")
    cleanup()
    useAppStore.getState().status.setDbSaveStatus("saving")
    render(
      <GlobalErrorBoundary>
        <Boom message="bad data" />
      </GlobalErrorBoundary>
    )
    expect(note()).toContain("may not have been saved")
    useAppStore.getState().status.setDbSaveStatus("idle")
  })
})
