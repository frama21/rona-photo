/** The Develop page composes the viewer, panels and mobile chrome inside the gate; the filmstrip is desktop only. */
import { afterEach, describe, expect, it } from "bun:test"
import { cleanup, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"

const stub = (name: string) => {
  const Stub = () => <div data-testid={name} />
  Stub.displayName = name
  return Stub
}
await mockModule("@/features/develop/components", async original => ({
  ...original,
  DesktopAdjustmentPanel: stub("adjustment-panel"),
  DevelopEffects: stub("effects"),
  DevelopGate: ({ children }: { children: React.ReactNode }) => <div data-testid="gate">{children}</div>,
  DevelopMobileChrome: stub("mobile-chrome"),
  DevelopViewerMain: stub("viewer-main"),
  MobileInfoDialog: stub("info-dialog")
}))
await mockModule("@/features/develop/components/Filmstrip", async original => ({
  ...original,
  Filmstrip: ({ safeAreaBottom }: { safeAreaBottom: boolean }) => (
    <div data-testid="filmstrip" data-safe-area={String(safeAreaBottom)} />
  )
}))
await mockModule("@/features/develop/components/histogram", async original => ({
  ...original,
  MobileHistogramOverlay: stub("histogram-overlay")
}))
await mockModule("@/features/develop/components/left-panel", async original => ({
  ...original,
  DevelopLeftPanel: stub("left-panel")
}))
await mockModule("@/features/develop/components/viewer", async original => ({
  ...original,
  RetouchHint: stub("retouch-hint")
}))

import { DevelopPage } from "../../../pages/DevelopPage"

afterEach(cleanup)

describe("DevelopPage", () => {
  it("keeps the effects outside the gate and everything else inside it", () => {
    render(<DevelopPage />)
    const gate = screen.getByTestId("gate")
    expect(gate.contains(screen.getByTestId("effects"))).toBe(false)
    for (const id of [
      "left-panel",
      "viewer-main",
      "filmstrip",
      "adjustment-panel",
      "histogram-overlay",
      "mobile-chrome",
      "retouch-hint",
      "info-dialog"
    ]) {
      expect(gate.contains(screen.getByTestId(id))).toBe(true)
    }
  })

  it("lays the panels out as left panel, canvas column (viewer then filmstrip), right panel", () => {
    render(<DevelopPage />)
    const row = screen.getByTestId("left-panel").parentElement!
    expect(Array.from(row.children).map(c => c.getAttribute("data-testid") ?? "column")).toEqual([
      "left-panel",
      "column",
      "adjustment-panel"
    ])
    const column = screen.getByTestId("viewer-main").parentElement!
    expect(Array.from(column.children).map(c => c.getAttribute("data-testid") ?? "filmstrip-row")).toEqual([
      "viewer-main",
      "filmstrip-row"
    ])
  })

  it("shows the filmstrip on desktop only, as wide as the column and without the bottom inset", () => {
    render(<DevelopPage />)
    const filmstrip = screen.getByTestId("filmstrip")
    expect(filmstrip.getAttribute("data-safe-area")).toBe("false")
    expect(filmstrip.parentElement!.className).toBe("hidden md:block")
  })
})
