import { describe, it, expect, afterEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { ProjectBanners } from "../../router/layouts/banners/ProjectBanners"

afterEach(() => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe("ProjectBanners (UI/UX §5.4)", () => {
  it("renders nothing for a normal project", () => {
    const { container } = render(<ProjectBanners />)
    expect(container).toBeEmptyDOMElement()
  })

  it("explains a read-only project politely", () => {
    render(<ProjectBanners />)
    act(() => useAppStore.setState(s => ({ catalog: { ...s.catalog, readOnly: true } })))
    const banner = screen.getByRole("status")
    expect(banner).toHaveTextContent("Read-only project.")
    expect(banner).toHaveTextContent("newer version of RONA")
  })

  it("announces a failed save assertively, and read-only wins over it", () => {
    render(<ProjectBanners />)
    act(() => useAppStore.setState(s => ({ status: { ...s.status, dbSaveStatus: "error" } })))
    expect(screen.getByRole("alert")).toHaveTextContent("Changes could not be saved.")
    act(() => useAppStore.setState(s => ({ catalog: { ...s.catalog, readOnly: true } })))
    expect(screen.queryByRole("alert")).toBeNull()
    expect(screen.getByRole("status")).toHaveTextContent("Read-only project.")
  })

  it("offers the waiting update and asks for it only when the user presses Reload", () => {
    render(<ProjectBanners />)
    act(() => useAppStore.getState().ui.setUpdateReady(true))
    expect(screen.getByRole("status")).toHaveTextContent("A new version is ready")
    expect(useAppStore.getState().ui.updateApplyRequested).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: "Reload" }))
    expect(useAppStore.getState().ui.updateApplyRequested).toBe(true)
  })

  it("says how many photos could not be read in a read-only project", () => {
    render(<ProjectBanners />)
    act(() => useAppStore.setState(s => ({ catalog: { ...s.catalog, readOnly: true, photosMissing: 3 } })))
    expect(screen.getByRole("status").textContent).not.toContain("newer version of RONA")
    expect(screen.getByRole("status").textContent).toContain("3 photos of this project could not be read")
  })
})
