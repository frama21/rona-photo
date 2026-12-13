/** A shell mounted inside a View Transition must not also play its enter animation (it restarted from opacity 0 after it). */
import { describe, it, expect, afterEach, vi } from "vitest"
import { cleanup, render } from "@testing-library/react"

vi.mock("../../../router/layouts/navbar/TopNavbar", () => ({ TopNavbar: () => null }))
vi.mock("../../../router/layouts/banners/ProjectBanners", () => ({ ProjectBanners: () => null }))
vi.mock("../../../router/layouts/status-bar/StatusBar", () => ({ StatusBar: () => null }))
vi.mock("../../../router/layouts/activity/ActivityPanel", () => ({ ActivityPanel: () => null }))
vi.mock("../../../router/layouts/screen/ScreenChange", () => ({ ScreenChange: () => null }))

import { AppShell } from "../../../router/layouts/AppShell"

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.vt
})

describe("AppShell enter animation", () => {
  it("plays when mounted normally, for both layouts", () => {
    for (const view of ["library", "develop"] as const) {
      const { container, unmount } = render(<AppShell view={view}>x</AppShell>)
      expect(container.firstElementChild).toHaveClass("animate-develop")
      unmount()
    }
  })

  it("is skipped when mounted inside a View Transition, and stays skipped after it ends", () => {
    document.documentElement.dataset.vt = ""
    const { container, rerender } = render(<AppShell view="develop">x</AppShell>)
    expect(container.firstElementChild).not.toHaveClass("animate-develop")
    delete document.documentElement.dataset.vt
    rerender(<AppShell view="develop">y</AppShell>)
    expect(container.firstElementChild).not.toHaveClass("animate-develop")
  })
})
