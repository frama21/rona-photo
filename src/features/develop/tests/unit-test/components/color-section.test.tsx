/** Color section on desktop: the basics plus the collapsed Color mix and Grading groups. */
import { describe, it, expect, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"

await mockModule("@/features/develop/components/edit-panel/components/panels/ColorPanel", () => ({
  ColorPanel: () => <p>basic color sliders</p>
}))
await mockModule("@/features/develop/components/edit-panel/components/panels/HSLPanel", () => ({
  HSLPanel: () => <p>hsl sliders</p>
}))
await mockModule("@/features/develop/components/edit-panel/components/panels/ColorGradingPanel", () => ({
  ColorGradingPanel: ({ compact }: { compact: boolean }) => <p>grading wheels compact={String(compact)}</p>
}))

import { ColorSection } from "../../../components/edit-panel/components/ColorSection"

afterEach(cleanup)

describe("ColorSection", () => {
  it("shows the basics and keeps Color mix and Grading collapsed", () => {
    render(<ColorSection />)
    expect(screen.getByText("basic color sliders")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Color mix" }).getAttribute("aria-expanded")).toBe("false")
    expect(screen.getByRole("button", { name: "Grading" }).getAttribute("aria-expanded")).toBe("false")
    expect(screen.queryByText("hsl sliders")).toBeNull()
    expect(screen.queryByText(/grading wheels/)).toBeNull()
  })

  it("opens Color mix and Grading independently, Grading in its roomy (non-compact) layout", () => {
    render(<ColorSection />)
    fireEvent.click(screen.getByRole("button", { name: "Color mix" }))
    expect(screen.getByText("hsl sliders")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Grading" }))
    expect(screen.getByText("grading wheels compact=false")).toBeTruthy()
    // Both stay open (the accordion is `multiple`).
    expect(screen.getByText("hsl sliders")).toBeTruthy()
  })
})
