import { describe, it, expect, afterEach } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { useAppStore } from "@shared/store"
import { ProjectBanners } from "../ProjectBanners"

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
    expect(banner).toHaveTextContent("newer version of LUMEN")
  })

  it("announces a failed save assertively, and read-only wins over it", () => {
    render(<ProjectBanners />)
    act(() => useAppStore.setState(s => ({ status: { ...s.status, dbSaveStatus: "error" } })))
    expect(screen.getByRole("alert")).toHaveTextContent("Changes could not be saved.")
    act(() => useAppStore.setState(s => ({ catalog: { ...s.catalog, readOnly: true } })))
    expect(screen.queryByRole("alert")).toBeNull()
    expect(screen.getByRole("status")).toHaveTextContent("Read-only project.")
  })
})
