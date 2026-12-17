import { afterEach, describe, expect, it } from "bun:test"
import { act, cleanup, render, screen } from "@testing-library/react"
import { ChipTabs } from "@/shared/components/ui"

afterEach(cleanup)

describe("ChipTabs icon tabs", () => {
  it("names an icon-only tab by its label, shows no text, and still switches panels", () => {
    render(
      <ChipTabs
        aria-label="Curve"
        tabs={[
          { value: "rgb", label: "RGB", icon: <span data-testid="ring" />, content: "rgb graph" },
          { value: "parametric", label: "Parametric", icon: <span />, content: "parametric graph" }
        ]}
      />
    )
    const rgb = screen.getByRole("tab", { name: "RGB" })
    expect(rgb).toHaveAttribute("aria-selected", "true")
    expect(rgb.textContent).toBe("")
    expect(screen.getByText("rgb graph")).toBeVisible()
    act(() => screen.getByRole("tab", { name: "Parametric" }).focus()) // what an arrow key does
    expect(screen.getByText("parametric graph")).toBeVisible()
  })
})
