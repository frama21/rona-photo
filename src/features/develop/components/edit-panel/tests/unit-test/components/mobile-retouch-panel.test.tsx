/** The phone Healing panel: tool chips, brush sliders and the spot count with Undo last / Clear all. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import type { RetouchSpot } from "@/core/entities/edit-settings"
import { useDevelopUiStore, useEditorStore } from "../../../../../stores"
import { MobileRetouchPanel } from "../../../components/panels/MobileRetouchPanel"

let store: ReturnType<typeof resetStore>
const ed = () => useEditorStore.getState()
const labels = () =>
  store
    .getState()
    .catalog.images.find(i => i.id === "a")!
    .history.map(h => h.label)
const spot = (id: string): RetouchSpot => ({
  id,
  mode: "heal",
  srcX: 0.2,
  srcY: 0.2,
  dstX: 0.5,
  dstY: 0.5,
  radius: 0.05,
  feather: 50,
  opacity: 100
})
const chip = (name: string | RegExp) => screen.getByRole("button", { name })
/** The sliders apply one live value per animation frame: the test runs the queued frames by hand. */
let frames: FrameRequestCallback[] = []
const frame = () =>
  act(() => {
    const run = frames
    frames = []
    for (const cb of run) cb(0)
  })

beforeEach(() => {
  store = resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
  ed().openInEditor("a")
  frames = []
  stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb))
  stubGlobal("cancelAnimationFrame", () => {})
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("MobileRetouchPanel", () => {
  it("arms the last used Healing tool when it opens without one, so the first tap works", () => {
    expect(ed().activeTool).toBe("none")
    render(<MobileRetouchPanel />)
    expect(ed().activeTool).toBe("heal")
    expect(chip("Heal")).toHaveAttribute("aria-pressed", "true")
    expect(chip("Clone")).toHaveAttribute("aria-pressed", "false")
  })

  it("arms the remembered tool rather than Heal, and leaves a tool that is already armed alone", () => {
    useDevelopUiStore.getState().setLastSpotTool("clone")
    const first = render(<MobileRetouchPanel />)
    expect(ed().activeTool).toBe("clone")
    first.unmount()
    ed().setActiveTool("redeye")
    render(<MobileRetouchPanel />)
    expect(ed().activeTool).toBe("redeye")
    expect(chip(/red eye/i)).toHaveAttribute("aria-pressed", "true")
  })

  it("choosing a chip arms that tool and remembers it", () => {
    render(<MobileRetouchPanel />)
    fireEvent.click(chip("Clone"))
    expect(ed().activeTool).toBe("clone")
    expect(useDevelopUiStore.getState().lastSpotTool).toBe("clone")
    expect(chip("Clone")).toHaveAttribute("aria-pressed", "true")
    expect(chip("Heal")).toHaveAttribute("aria-pressed", "false")
  })

  it("Red Eye has no Feather slider, Heal and Clone do", () => {
    render(<MobileRetouchPanel />)
    expect(screen.getByRole("slider", { name: "Feather" })).toBeInTheDocument()
    fireEvent.click(chip(/red eye/i))
    expect(screen.queryByRole("slider", { name: "Feather" })).toBeNull()
    fireEvent.click(chip("Clone"))
    expect(screen.getByRole("slider", { name: "Feather" })).toBeInTheDocument()
  })

  it("the Brush size and Feather sliders change the brush and show its values", () => {
    render(<MobileRetouchPanel />)
    expect(ed().brushSettings).toMatchObject({ size: 80, feather: 50 })
    for (const [name, key] of [
      ["Brush size", "ArrowRight"],
      ["Feather", "ArrowLeft"]
    ]) {
      const slider = screen.getByRole("slider", { name })
      fireEvent.keyDown(slider, { key })
      frame()
      fireEvent.keyUp(slider, { key })
    }
    expect(ed().brushSettings).toMatchObject({ size: 81, feather: 49 })
    expect(screen.getByText("81")).toBeInTheDocument()
    expect(screen.getByText("49")).toBeInTheDocument()
  })

  it("lists no spot count until there are spots", () => {
    render(<MobileRetouchPanel />)
    expect(screen.queryByRole("button", { name: "Undo last" })).toBeNull()
  })

  it("counts the spots; Undo last removes the newest as one undo step", () => {
    ed().setAdjustment("retouch", [spot("s1"), spot("s2")])
    render(<MobileRetouchPanel />)
    expect(screen.getByText("2 spots")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Undo last" }))
    expect(ed().editSettings.retouch.map(s => s.id)).toEqual(["s1"])
    expect(labels()).toEqual(["Delete Retouch Spot"])
    expect(screen.getByText("1 spot")).toBeInTheDocument()
  })

  it("Clear all removes every spot as one undo step and the count goes away", () => {
    ed().setAdjustment("retouch", [spot("s1"), spot("s2"), spot("s3")])
    render(<MobileRetouchPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }))
    expect(ed().editSettings.retouch).toEqual([])
    expect(labels()).toEqual(["Clear Retouch Spots"])
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull()
  })

  it("the reset restores the Healing settings", () => {
    ed().setAdjustment("retouch", [spot("s1")])
    render(<MobileRetouchPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Reset Healing settings" }))
    expect(ed().editSettings.retouch).toEqual([])
  })
})
