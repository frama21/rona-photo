/** The Develop tool rail and the left-panel navigator, which size and list themselves from their constants. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../../test/store-test-utils"

const thumb = { url: null as string | null }
await mockModule("@/shared/services/catalog", () => ({ useThumbnail: () => thumb.url }))

import { useEditorStore } from "../../../stores"
import { ToolRail } from "../../../components/ToolRail/ToolRail"
import { TOOLS } from "../../../components/ToolRail/constants"
import { NavigatorMini } from "../../../components/left-panel/components/NavigatorMini"
import { MAX_H, MAX_W } from "../../../components/left-panel/constants"

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  thumb.url = null
})
afterEach(cleanup)

describe("ToolRail", () => {
  it("offers Edit, Crop, Masking and Presets and presses Edit while an edit section is open", () => {
    useAppStore.getState().ui.setOpenPanels(["light"])
    render(<ToolRail />)
    expect(TOOLS.map(t => t.id)).toEqual(["edit", "crop", "masking", "presets"])
    expect(screen.getAllByRole("button").map(b => b.getAttribute("aria-label"))).toEqual([
      "Edit",
      "Crop & Straighten",
      "Masking",
      "Presets"
    ])
    expect(screen.getByRole("button", { name: "Edit" }).getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("button", { name: "Masking" }).getAttribute("aria-pressed")).toBe("false")
  })

  it("opens a tool's panel, and returns to the edit sections when it is pressed again", () => {
    render(<ToolRail />)
    fireEvent.click(screen.getByRole("button", { name: "Masking" }))
    expect(useAppStore.getState().ui.openPanels).toEqual(["masking"])
    expect(screen.getByRole("button", { name: "Masking" }).getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("button", { name: "Edit" }).getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(screen.getByRole("button", { name: "Masking" }))
    expect(useAppStore.getState().ui.openPanels).toEqual(["light"])
    fireEvent.click(screen.getByRole("button", { name: "Presets" }))
    fireEvent.click(screen.getByRole("button", { name: "Edit" }))
    expect(useAppStore.getState().ui.openPanels).toEqual(["light"])
  })
})

describe("NavigatorMini", () => {
  const box = () => screen.getByRole("img", { name: "Photo navigator" })

  it("says so while no photo is open", () => {
    render(<NavigatorMini />)
    expect(screen.getByText("No image open.")).toBeTruthy()
  })

  it("fits a wide photo to the box width and a tall one to the box height", () => {
    useAppStore.getState().catalog.updateImage("a", { dimensions: { width: 1000, height: 1000 } })
    useEditorStore.getState().openInEditor("a")
    const { unmount } = render(<NavigatorMini />)
    // Square: the height cap wins.
    expect(box().style.width).toBe(`${MAX_H}px`)
    expect(box().style.height).toBe(`${MAX_H}px`)
    expect(screen.getByText("Fit")).toBeTruthy()
    expect(box().querySelector("img")).toBeNull() // still loading: a shimmer stands in
    unmount()
    useAppStore.getState().catalog.updateImage("a", { dimensions: { width: 4000, height: 1000 } })
    render(<NavigatorMini />)
    expect(box().style.width).toBe(`${MAX_W}px`)
    expect(box().style.height).toBe(`${MAX_W / 4}px`)
  })

  it("marks the visible region and the zoom percentage once zoomed in", () => {
    thumb.url = "blob:thumb"
    useEditorStore.getState().openInEditor("a")
    useEditorStore.getState().setZoom(2)
    useEditorStore.getState().setViewport({ cx: 0.5, cy: 0.5, w: 0.5, h: 0.5 })
    render(<NavigatorMini />)
    expect(screen.getByText("200%")).toBeTruthy()
    expect(box().querySelector("img")?.getAttribute("src")).toBe("blob:thumb")
    const region = box().querySelector<HTMLElement>("div[aria-hidden=true]")
    expect(region?.style.left).toBe("25%")
    expect(region?.style.width).toBe("50%")
  })
})
