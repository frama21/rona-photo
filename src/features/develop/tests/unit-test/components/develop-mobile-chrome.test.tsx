/** Phone Develop chrome: the sheet, the Edit tool row, the bottom bar, Curve mode and the measured stack height. */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import type { ReactNode } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"

await mockModule("@/features/develop/components/edit-panel", () => ({
  AdjustmentPanel: (p: { compact?: boolean; activeSection?: string }) => (
    <p>
      panel compact={String(p.compact)} section={p.activeSection}
    </p>
  ),
  CurveOverlay: (p: { mode: string; bottom: number }) => <p>overlay {`${p.mode}@${p.bottom}`}</p>,
  CurveModeBar: (p: { mode: string; onModeChange: (m: string) => void; onDone: () => void }) => (
    <div>
      <span>curve bar {p.mode}</span>
      <button onClick={() => p.onModeChange("red")}>mode red</button>
      <button onClick={p.onDone}>curve done</button>
    </div>
  )
}))
await mockModule("@/features/develop/components/MobileToolbar", () => ({
  MobileSheet: (p: {
    open: boolean
    hidden: boolean
    label: string
    scrollKey: string
    onClose: () => void
    children: ReactNode
  }) => (
    <section aria-label={p.label} data-open={p.open} data-hidden={p.hidden} data-scroll={p.scrollKey}>
      {p.children}
      <button onClick={p.onClose}>close sheet</button>
    </section>
  ),
  MobileEditTools: (p: { active: string; collapsed: boolean; onChange: (t: string) => void }) => (
    <div data-testid="tools" data-active={p.active} data-collapsed={p.collapsed}>
      <button onClick={() => p.onChange("light")}>tool light</button>
      <button onClick={() => p.onChange("color")}>tool color</button>
      <button onClick={() => p.onChange("")}>tool none</button>
    </div>
  ),
  MobileToolbar: (p: { activeSection: string; onSectionChange: (s: string) => void }) => (
    <nav data-section={p.activeSection}>
      <button onClick={() => p.onSectionChange("presets")}>go presets</button>
      <button onClick={() => p.onSectionChange("edit")}>go edit</button>
    </nav>
  )
}))

import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { DevelopMobileChrome } from "../../../components/DevelopMobileChrome"

const ui = () => useDevelopUiStore.getState()
let observers: { cb: () => void; target: Element | null; disconnected: boolean }[] = []
class FakeResizeObserver {
  entry = { cb: () => {}, target: null as Element | null, disconnected: false }
  constructor(cb: () => void) {
    this.entry.cb = cb
    observers.push(this.entry)
  }
  observe(el: Element) {
    this.entry.target = el
  }
  disconnect() {
    this.entry.disconnected = true
  }
}

beforeEach(() => {
  observers = []
  stubGlobal("ResizeObserver", FakeResizeObserver)
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ height: 180 } as DOMRect)
  ui().setMobileBottomSheet("none")
  ui().resetMobileChrome()
  useEditorStore.setState({ activeTool: "none" })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  unstubAllGlobals()
})

const sheet = () => screen.getByRole("region", { name: "Adjustments" })
const tools = () => screen.queryByTestId("tools")

describe("DevelopMobileChrome", () => {
  it("shows the sheet closed, no tool row and the bottom bar on the Edit section", () => {
    render(<DevelopMobileChrome />)
    expect(sheet().getAttribute("data-open")).toBe("false")
    expect(tools()).toBeNull()
    expect(document.querySelector("nav")?.getAttribute("data-section")).toBe("edit")
    expect(screen.getByText("panel compact=true section=edit")).toBeTruthy()
  })

  it("with the Edit sheet open it shows the tool row and the selected tool's panel", () => {
    ui().setMobileBottomSheet("tools")
    render(<DevelopMobileChrome />)
    expect(sheet().getAttribute("data-open")).toBe("true")
    expect(sheet().getAttribute("data-scroll")).toBe("light")
    expect(tools()?.getAttribute("data-active")).toBe("light")
    expect(screen.getByText("panel compact=true section=light")).toBeTruthy()
  })

  it("the sheet is hidden while Guided Upright draws on the photo", () => {
    ui().setMobileBottomSheet("tools")
    render(<DevelopMobileChrome />)
    expect(sheet().getAttribute("data-hidden")).toBe("false")
    act(() => useEditorStore.setState({ activeTool: "guided-upright" }))
    expect(sheet().getAttribute("data-hidden")).toBe("true")
  })

  it("picking another tool disarms the viewer tool, opens its sliders and shows them", () => {
    ui().setMobileBottomSheet("tools")
    ui().setMobileChrome({ mobilePanelHidden: true })
    useEditorStore.setState({ activeTool: "crop" })
    render(<DevelopMobileChrome />)
    expect(sheet().getAttribute("data-open")).toBe("false")
    fireEvent.click(screen.getByText("tool color"))
    expect(useEditorStore.getState().activeTool).toBe("none")
    expect(ui().mobileEditTool).toBe("color")
    expect(ui().mobilePanelHidden).toBe(false)
    expect(sheet().getAttribute("data-open")).toBe("true")
  })

  it("re-tapping the open tool tucks its sliders away, and again brings them back", () => {
    ui().setMobileBottomSheet("tools")
    useEditorStore.setState({ activeTool: "crop" })
    render(<DevelopMobileChrome />)
    fireEvent.click(screen.getByText("tool light"))
    expect(ui().mobilePanelHidden).toBe(true)
    expect(useEditorStore.getState().activeTool).toBe("none")
    expect(tools()?.getAttribute("data-collapsed")).toBe("true")
    fireEvent.click(screen.getByText("tool light"))
    expect(ui().mobilePanelHidden).toBe(false)
  })

  it("tapping with no tool open picks it instead of toggling", () => {
    ui().setMobileBottomSheet("tools")
    ui().setMobileChrome({ mobileEditTool: "" })
    render(<DevelopMobileChrome />)
    fireEvent.click(screen.getByText("tool none"))
    expect(ui().mobileEditTool).toBe("")
    expect(ui().mobilePanelHidden).toBe(false)
  })

  it("the sheet's close tucks the panel away; a bar section change unhides it", () => {
    ui().setMobileBottomSheet("tools")
    render(<DevelopMobileChrome />)
    fireEvent.click(screen.getByText("close sheet"))
    expect(ui().mobilePanelHidden).toBe(true)
    fireEvent.click(screen.getByText("go presets"))
    expect(ui().mobileSection).toBe("presets")
    expect(ui().mobilePanelHidden).toBe(false)
  })

  it("Curve mode replaces the sheet and bars with the Curve bar over the graph, and Done leaves it", () => {
    ui().setMobileChrome({ mobileCurve: "rgb", mobileStackHeight: 150 })
    render(<DevelopMobileChrome />)
    expect(screen.getByText("overlay rgb@150")).toBeTruthy()
    expect(screen.getByText("curve bar rgb")).toBeTruthy()
    expect(screen.queryByRole("region", { name: "Adjustments" })).toBeNull()
    fireEvent.click(screen.getByText("mode red"))
    expect(ui().mobileCurve).toBe("red")
    fireEvent.click(screen.getByText("curve done"))
    expect(ui().mobileCurve).toBeNull()
    expect(sheet()).toBeTruthy()
  })

  it("measures the stack: it lifts toasts above it and publishes its height, and cleans up", () => {
    const { unmount } = render(<DevelopMobileChrome />)
    const ro = observers[0]
    expect(ro?.target?.className).toContain("bottom-0")
    act(() => ro?.cb())
    expect(ui().mobileStackHeight).toBe(180)
    expect(document.documentElement.style.getPropertyValue("--toast-lift")).toBe("188px")
    unmount()
    expect(ro?.disconnected).toBe(true)
    expect(document.documentElement.style.getPropertyValue("--toast-lift")).toBe("")
  })

  it("forgets the mobile chrome state when Develop closes", () => {
    ui().setMobileChrome({ mobileSection: "presets", mobileEditTool: "color", mobilePanelHidden: true })
    const { unmount } = render(<DevelopMobileChrome />)
    unmount()
    expect(ui().mobileSection).toBe("edit")
    expect(ui().mobileEditTool).toBe("light")
    expect(ui().mobilePanelHidden).toBe(false)
  })
})
