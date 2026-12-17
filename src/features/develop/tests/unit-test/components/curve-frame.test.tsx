/** The square graph of the Curve editor: grid, identity diagonal and its two looks (panel and over the photo). */
import { describe, it, expect, afterEach } from "bun:test"
import { createRef } from "react"
import { cleanup, render } from "@testing-library/react"
import { CurveFrame } from "../../../components/edit-panel/components/curve/CurveFrame"

afterEach(cleanup)

const svg = (container: HTMLElement) => container.querySelector("svg") as SVGSVGElement

describe("CurveFrame", () => {
  it("draws a 25/50/75 % grid, a dashed diagonal and the children, on the canvas background in the panel", () => {
    const { container } = render(
      <CurveFrame>
        <circle data-testid="handle" />
      </CurveFrame>
    )
    const frame = svg(container)
    expect(frame.getAttribute("viewBox")).toBe("0 0 256 256")
    const grid = [...frame.querySelectorAll("g")]
    expect(grid).toHaveLength(3)
    expect(grid.map(g => g.querySelector("line")?.getAttribute("x1"))).toEqual(["64", "128", "192"])
    expect(frame.querySelector("line[stroke-dasharray='4 4']")).not.toBeNull()
    expect(frame.querySelector("[data-testid='handle']")).not.toBeNull()
    expect(frame.getAttribute("class")).toContain("bg-canvas")
    expect(frame.querySelector("rect")).toBeNull()
    expect(grid[0]?.getAttribute("class")).toBe("stroke-border")
  })

  it("over the photo it draws in white with an outline rect, and sizes itself to `size` px", () => {
    const { container } = render(
      <CurveFrame onPhoto size={180} style={{ opacity: 0.5 }}>
        <circle />
      </CurveFrame>
    )
    const frame = svg(container)
    expect(frame.getAttribute("class")).not.toContain("bg-canvas")
    expect(frame.getAttribute("class")).toContain("drop-shadow")
    expect(frame.style.width).toBe("180px")
    expect(frame.style.height).toBe("180px")
    expect(frame.style.opacity).toBe("0.5")
    expect(frame.querySelector("rect")?.getAttribute("class")).toContain("stroke-white/40")
    expect(frame.querySelector("g")?.getAttribute("class")).toBe("stroke-white/40")
  })

  it("forwards its ref and extra props to the svg, and keeps the style when not on the photo", () => {
    const ref = createRef<SVGSVGElement>()
    const { container } = render(
      <CurveFrame ref={ref} aria-label="Tone curve" size={99} style={{ opacity: 0.3 }}>
        <g />
      </CurveFrame>
    )
    expect(ref.current === svg(container)).toBe(true)
    expect(svg(container).getAttribute("aria-label")).toBe("Tone curve")
    expect(svg(container).style.width).toBe("")
    expect(svg(container).style.opacity).toBe("0.3")
  })
})
