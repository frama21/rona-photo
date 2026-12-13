/** Color Grading zones (DS GraphEditor "Color Grading RONA"): Lightroom's four icon tabs, Global without Blending/Balance. */
import { afterEach, describe, expect, it } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { ColorGradingPanel } from "../../../components/panels"

afterEach(cleanup)

describe.each([
  ["desktop", {}],
  ["phone sheet", { onDone: () => {} }]
])("ColorGradingPanel (%s)", (_, props) => {
  it("has Shadows / Midtones / Highlights / Global icon tabs, Midtones first, and hides Blending and Balance on Global", () => {
    render(<ColorGradingPanel {...props} />)
    const names = screen.getAllByRole("tab").map(t => t.getAttribute("aria-label"))
    expect(names).toEqual(["Shadows", "Midtones", "Highlights", "Global"])
    expect(screen.getByRole("tab", { name: "Midtones" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getAllByText("Blending").length).toBeGreaterThan(0)

    act(() => screen.getByRole("tab", { name: "Global" }).focus()) // what an arrow key does
    expect(screen.getByRole("tab", { name: "Global" })).toHaveAttribute("aria-selected", "true")
    expect(screen.queryByText("Blending")).toBeNull()
    expect(screen.queryByText("Balance")).toBeNull()
  })
})
