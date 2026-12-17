/** The Healing panel: tool picker, brush settings and the editable list of retouch spots. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import type { RetouchSpot } from "@/core/entities/edit-settings"

const announce = vi.fn<(message: string) => void>()
await mockModule("@/shared/components/a11y", () => ({ announce: (m: string) => announce(m) }))

const { RetouchPanel } = await import("../../../components/panels/RetouchPanel")
const { useEditorStore } = await import("../../../../../stores")

const spot = (id: string, mode: RetouchSpot["mode"], over: Partial<RetouchSpot> = {}): RetouchSpot => ({
  id,
  mode,
  srcX: 0.4,
  srcY: 0.5,
  dstX: 0.5,
  dstY: 0.5,
  radius: 0.05,
  feather: 50,
  opacity: 100,
  ...over
})
const ed = () => useEditorStore.getState()
const spots = () => ed().editSettings.retouch
const lastHistory = () => useAppStore.getState().catalog.images[0].history.at(-1)?.label

beforeEach(() => {
  announce.mockClear()
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
})
afterEach(cleanup)

describe("RetouchPanel on a phone", () => {
  it("hands over to the mobile panel, which arms a Healing tool", () => {
    render(<RetouchPanel compact />)
    expect(ed().activeTool).toBe("heal")
    expect(screen.getByRole("button", { name: "Clone" })).toBeTruthy()
  })
})

describe("RetouchPanel tool and brush", () => {
  it("shows no tool as chosen until one is armed, then arms the picked tool", () => {
    render(<RetouchPanel />)
    const tool = (name: string) => screen.getByRole("button", { name })
    expect(["Heal", "Clone", "Red eye"].map(n => tool(n).getAttribute("aria-pressed"))).toEqual([
      "false",
      "false",
      "false"
    ])
    fireEvent.click(tool("Clone"))
    expect(ed().activeTool).toBe("clone")
    expect(tool("Clone").getAttribute("aria-pressed")).toBe("true")
  })

  it("explains red-eye correction instead of the spot tools when Red Eye is armed", () => {
    render(<RetouchPanel />)
    expect(screen.getByText(/Click the photo to place a spot/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Red eye" }))
    expect(screen.getByText(/Click each red pupil/)).toBeTruthy()
    expect(screen.queryByText(/Click the photo to place a spot/)).toBeNull()
  })

  it("writes the brush size and feather to the editor", () => {
    render(<RetouchPanel />)
    const press = (name: string, key: string) => {
      const slider = screen.getByRole("slider", { name })
      fireEvent.keyDown(slider, { key })
      fireEvent.keyUp(slider, { key })
    }
    press("Brush size", "ArrowRight")
    expect(ed().brushSettings.size).toBe(81)
    press("Brush size", "End")
    expect(ed().brushSettings.size).toBe(300)
    press("Feather", "Home")
    expect(ed().brushSettings.feather).toBe(0)
    expect(screen.getByText("300")).toBeTruthy()
  })
})

describe("RetouchPanel spot list", () => {
  it("says there are no spots and offers no Clear all", () => {
    render(<RetouchPanel />)
    expect(screen.getByText("No retouch spots yet.")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull()
  })

  it("lists each spot with its mode, and a red-eye spot has no source offsets", () => {
    ed().setAdjustment("retouch", [spot("s1", "heal"), spot("s2", "redeye")])
    render(<RetouchPanel />)
    const items = document.querySelectorAll("details")
    expect(items).toHaveLength(2)
    expect(within(items[0] as HTMLElement).getByText("heal")).toBeTruthy()
    expect(within(items[0] as HTMLElement).getByLabelText("Spot 1: Source ΔX (%)")).toBeTruthy()
    expect(within(items[1] as HTMLElement).getByText("red eye")).toBeTruthy()
    expect(within(items[1] as HTMLElement).getByLabelText("Spot 2: X (%)")).toBeTruthy()
    expect(within(items[1] as HTMLElement).queryByLabelText("Spot 2: Source ΔX (%)")).toBeNull()
  })

  it("shows a spot's position and source offset as percentages", () => {
    ed().setAdjustment("retouch", [spot("s1", "clone")])
    render(<RetouchPanel />)
    const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
    expect([value("Spot 1: X (%)"), value("Spot 1: Y (%)")]).toEqual(["50.0", "50.0"])
    expect([value("Spot 1: Source ΔX (%)"), value("Spot 1: Source ΔY (%)")]).toEqual(["-10.0", "0.0"])
  })

  it("moves only that spot and, on Enter, commits one history step and an announcement", () => {
    ed().setAdjustment("retouch", [spot("s1", "clone"), spot("s2", "clone")])
    render(<RetouchPanel />)
    const field = screen.getByLabelText("Spot 2: X (%)")
    fireEvent.focus(field)
    fireEvent.change(field, { target: { value: "30" } })
    expect(announce).not.toHaveBeenCalled()
    fireEvent.keyDown(field, { key: "Enter" })
    expect(spots()[1].dstX).toBeCloseTo(0.3)
    expect(spots()[0].dstX).toBe(0.5)
    expect(lastHistory()).toBe("Spot 2 x")
    expect(announce).toHaveBeenCalledWith("Spot 2 X 30%")
  })

  it("edits the source offset of a spot", () => {
    ed().setAdjustment("retouch", [spot("s1", "heal")])
    render(<RetouchPanel />)
    const field = screen.getByLabelText("Spot 1: Source ΔY (%)")
    fireEvent.focus(field)
    fireEvent.change(field, { target: { value: "5" } })
    fireEvent.keyDown(field, { key: "Enter" })
    expect(spots()[0].srcY).toBeCloseTo(0.55)
    expect(lastHistory()).toBe("Spot 1 offsetY")
  })

  it("deletes one spot as one undo step", () => {
    ed().setAdjustment("retouch", [spot("s1", "heal"), spot("s2", "clone")])
    render(<RetouchPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Delete spot 1" }))
    expect(spots().map(s => s.id)).toEqual(["s2"])
    expect(lastHistory()).toBe("Delete Retouch Spot")
  })

  it("clears every spot as one undo step", () => {
    ed().setAdjustment("retouch", [spot("s1", "heal"), spot("s2", "clone")])
    render(<RetouchPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }))
    expect(spots()).toEqual([])
    expect(lastHistory()).toBe("Clear Retouch Spots")
    expect(screen.getByText("No retouch spots yet.")).toBeTruthy()
  })
})
