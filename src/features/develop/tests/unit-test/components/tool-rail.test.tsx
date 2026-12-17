/** The develop tool rail: pressed state follows the open panel, a press opens a tool, a second press returns to Edit. */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { ToolRail } from "../../../components/ToolRail/ToolRail"

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(cleanup)

const tool = (name: string) => screen.getByRole("button", { name })
const panels = () => useAppStore.getState().ui.openPanels

describe("ToolRail", () => {
  it("is one labelled horizontal toolbar with the four tools, Edit pressed by default", () => {
    render(<ToolRail />)
    const bar = screen.getByRole("toolbar", { name: "Tools" })
    expect(bar.getAttribute("aria-orientation")).toBe("horizontal")
    for (const n of ["Edit", "Crop & Straighten", "Masking", "Presets"]) expect(tool(n)).toBeTruthy()
    expect(tool("Edit").getAttribute("aria-pressed")).toBe("true")
    expect(tool("Crop & Straighten").getAttribute("aria-pressed")).toBe("false")
  })

  it("opens a tool's panel and presses only that tool", () => {
    render(<ToolRail />)
    fireEvent.click(tool("Masking"))
    expect(panels()).toEqual(["masking"])
    expect(tool("Masking").getAttribute("aria-pressed")).toBe("true")
    expect(tool("Edit").getAttribute("aria-pressed")).toBe("false")
  })

  it("pressing the open tool again returns to the edit sections", () => {
    render(<ToolRail />)
    fireEvent.click(tool("Crop & Straighten"))
    expect(panels()).toEqual(["crop"])
    fireEvent.click(tool("Crop & Straighten"))
    expect(panels()).toEqual(["light"])
    expect(tool("Edit").getAttribute("aria-pressed")).toBe("true")
  })

  it("Edit always goes back to the first edit section", () => {
    useAppStore.getState().ui.setOpenPanels(["presets"])
    render(<ToolRail />)
    expect(tool("Presets").getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(tool("Edit"))
    expect(panels()).toEqual(["light"])
  })

  it("has one tab stop and the arrow keys move focus between tools", () => {
    render(<ToolRail />)
    const edit = tool("Edit")
    act(() => edit.focus())
    expect(edit.tabIndex).toBe(0)
    expect(tool("Masking").tabIndex).toBe(-1)
    act(() => void fireEvent.keyDown(edit, { key: "ArrowRight" }))
    expect(document.activeElement).toBe(tool("Crop & Straighten"))
  })
})
