/** The masking panel: creating, selecting and editing masks (cards, sliders, gradient fields) and the AI masks. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { MAX_MASKS_PER_IMAGE } from "@/app/config"
import { createMask, type Mask } from "@/core/entities/masks"
import { currentDialog, settleDialog } from "@/shared/components/ui/services/confirm-dialog.service"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../../test/store-test-utils"
import { useEditorStore } from "../../../stores"

const announce = vi.fn<(text: string) => void>()
await mockModule("@/shared/components/a11y", () => ({ announce }))
const ai = { gate: Promise.resolve() as Promise<void>, fail: false, calls: [] as Array<[number, boolean]> }
const aiMask = { current: null as unknown as Mask }
await mockModule("@/features/develop/components/masking/services/ai-mask.service", () => ({
  generateSubjectMask: async (_bitmap: unknown, existing: number, background: boolean) => {
    ai.calls.push([existing, background])
    await ai.gate
    if (ai.fail) throw new Error("model exploded")
    return { mask: aiMask.current, bitmap: null }
  }
}))
const catalogBitmap = { current: { width: 8, height: 8 } as unknown }
await mockModule("@/shared/services/catalog", () => ({ loadEditBitmap: async () => catalogBitmap.current }))

const { MaskingPanel } = await import("../../../components/masking/panel/components/MaskingPanel")
const { MaskGeometryFields } = await import("../../../components/masking/panel/components/MaskGeometryFields")
const { SliderRow, BrushSlider } = await import("../../../components/masking/panel/components/MaskSliders")
const { useImageAspect } = await import("../../../components/masking/panel/hooks")

const ed = () => useEditorStore.getState()
const photo = () => useAppStore.getState().catalog.images.find(i => i.id === "a")!
const labels = () => photo().history.map(h => h.label)
const mask = (i = 0) => ed().masks[i]

let frames: FrameRequestCallback[] = []
/** Runs the animation frames the sliders queued (one live value per frame). */
const frame = () =>
  act(() => {
    const run = frames
    frames = []
    for (const cb of run) cb(0)
  })
/** Types a number into a field and presses Enter: one live change and one commit. */
const typeInto = (input: HTMLElement, value: string) => {
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
  frame()
  fireEvent.keyDown(input, { key: "Enter" })
  frame()
}
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 20)))

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  frames = []
  stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb))
  stubGlobal("cancelAnimationFrame", () => {})
  announce.mockClear()
  ai.gate = Promise.resolve()
  ai.fail = false
  ai.calls = []
  catalogBitmap.current = { width: 8, height: 8 }
  aiMask.current = { ...createMask("radial", [] as Mask[], "ai-1"), name: "Mask 1: Subject (AI)" }
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  getSnapshot().forEach(t => dismissToast(t.id))
  while (currentDialog()) settleDialog(false)
  unstubAllGlobals()
})

/** Opens the Create mask menu and picks an entry. */
async function create(item: string | RegExp) {
  fireEvent.click(screen.getByRole("button", { name: "Create mask" }))
  fireEvent.click(await screen.findByRole("menuitem", { name: item }))
  await settle()
}
const toasts = () => getSnapshot().map(t => `${t.type}:${t.title}${t.description ? `:${t.description}` : ""}`)

describe("MaskingPanel: creating masks", () => {
  it("starts empty with a hint, nothing to clear, and a compact variant with tighter spacing", () => {
    const { container } = render(<MaskingPanel compact />)
    expect(screen.getByText("No masks yet. Create one to apply local adjustments.")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Clear all" }).hasAttribute("disabled")).toBe(true)
    expect(container.firstElementChild?.className).toContain("gap-1.5")
  })

  it.each([
    [/^Brush/, "brush"],
    [/^Linear gradient/i, "linear"],
    [/^Radial gradient/i, "radial"]
  ] as const)("the %s entry adds a mask, selects it and arms its tool", async (item, kind) => {
    render(<MaskingPanel />)
    await create(item)
    expect(ed().masks.map(m => m.kind)).toEqual([kind])
    expect(ed().activeMaskId).toBe(mask().id)
    expect(ed().activeTool).toBe(kind)
    expect(screen.getByRole("button", { name: mask().name })).toBeTruthy()
    expect(labels()).toEqual([`Added ${kind} mask`])
  })

  it("disables Create mask once the photo holds the most masks allowed", () => {
    for (let i = 0; i < MAX_MASKS_PER_IMAGE; i++) ed().addMask("brush")
    render(<MaskingPanel />)
    expect(screen.getByRole("button", { name: "Create mask" }).hasAttribute("disabled")).toBe(true)
  })

  it("toggles the overlay switch", () => {
    render(<MaskingPanel />)
    const sw = screen.getByRole("switch", { name: "Overlay" })
    const before = ed().showMaskOverlay
    fireEvent.click(sw)
    expect(ed().showMaskOverlay).toBe(!before)
  })

  it("clears every mask only after the confirmation is accepted", async () => {
    ed().addMask("brush")
    ed().addMask("radial")
    render(<MaskingPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }))
    expect(currentDialog()?.title).toBe("Remove all masks from this image?")
    settleDialog(false)
    await settle()
    expect(ed().masks).toHaveLength(2)
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }))
    settleDialog(true)
    await settle()
    expect(ed().masks).toHaveLength(0)
    expect(screen.getByText(/No masks yet/)).toBeTruthy()
  })
})

describe("MaskingPanel: AI masks", () => {
  it("Select subject adds the generated mask, says so, and holds the menu entries while it runs", async () => {
    let open = () => {}
    ai.gate = new Promise<void>(resolve => (open = resolve))
    render(<MaskingPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Create mask" }))
    fireEvent.click(await screen.findByRole("menuitem", { name: /Select subject/ }))
    await settle()
    // While the model runs the AI entries are disabled.
    fireEvent.click(screen.getByRole("button", { name: "Create mask" }))
    const busy = await screen.findByRole("menuitem", { name: /Select background/ })
    expect(busy.getAttribute("aria-disabled")).toBe("true")
    fireEvent.keyDown(busy, { key: "Escape" })
    open()
    await settle()
    expect(ai.calls).toEqual([[0, false]])
    expect(ed().masks.map(m => m.name)).toEqual(["Mask 1: Subject (AI)"])
    expect(toasts()).toEqual(["success:Subject (AI) created:Adjust its sliders to apply local edits."])
  })

  it("Select background asks for the inverted subject", async () => {
    aiMask.current = { ...aiMask.current, name: "Mask 1: Background (AI)" }
    ed().addMask("brush")
    render(<MaskingPanel />)
    await create(/Select background/)
    expect(ai.calls).toEqual([[1, true]])
    expect(toasts()).toEqual(["success:Background (AI) created:Adjust its sliders to apply local edits."])
  })

  it("names the toast 'AI mask' when the generated name has no label part", async () => {
    aiMask.current = { ...aiMask.current, name: "plain" }
    render(<MaskingPanel />)
    await create(/Select subject/)
    expect(toasts()[0]).toBe("success:AI mask created:Adjust its sliders to apply local edits.")
  })

  it("reports a model failure as an error toast and adds no mask", async () => {
    ai.fail = true
    render(<MaskingPanel />)
    await create(/Select subject/)
    expect(ed().masks).toHaveLength(0)
    expect(toasts()).toEqual(["error:AI mask failed:model exploded"])
  })

  it("reports a preview that cannot be loaded", async () => {
    catalogBitmap.current = null
    render(<MaskingPanel />)
    await create(/Select subject/)
    expect(ai.calls).toEqual([])
    expect(toasts()).toEqual(["error:AI mask failed:Could not load image preview"])
  })

  it("does nothing when no photo is open", async () => {
    ed().closeEditor()
    render(<MaskingPanel />)
    await create(/Select subject/)
    expect(ai.calls).toEqual([])
    expect(toasts()).toEqual([])
  })
})

describe("MaskCard", () => {
  it("lists a mask with its row controls and marks the active one", () => {
    ed().addMask("brush")
    ed().addMask("linear")
    ed().setActiveMask(mask(0).id)
    render(<MaskingPanel />)
    expect(screen.getByRole("button", { name: mask(0).name }).getAttribute("aria-current")).toBe("true")
    expect(screen.getByRole("button", { name: mask(1).name }).getAttribute("aria-current")).toBeNull()
    // Only the active mask opens its tabs.
    expect(screen.getAllByRole("tablist")).toHaveLength(1)
  })

  it("selecting a mask makes it active and arms its drawing tool, but leaves the tool alone for AI masks", () => {
    ed().addMask("radial")
    ed().addMask("brush")
    ed().addMaskObject({ ...mask(0), id: "ai-x", kind: "ai-subject", name: "Mask 3: Subject (AI)" } as Mask)
    ed().setActiveTool("none")
    render(<MaskingPanel />)
    fireEvent.click(screen.getByRole("button", { name: mask(0).name }))
    expect([ed().activeMaskId, ed().activeTool]).toEqual([mask(0).id, "radial"])
    fireEvent.click(screen.getByRole("button", { name: mask(1).name }))
    expect([ed().activeMaskId, ed().activeTool]).toEqual([mask(1).id, "brush"])
    ed().setActiveTool("none")
    fireEvent.click(screen.getByRole("button", { name: "Mask 3: Subject (AI)" }))
    expect([ed().activeMaskId, ed().activeTool]).toEqual(["ai-x", "none"])
    ed().setActiveMask(mask(0).id)
    fireEvent.click(screen.getByRole("button", { name: mask(1).name }))
    expect(ed().activeMaskId).toBe(mask(1).id)
  })

  it("hides and shows, inverts and deletes a mask", () => {
    ed().addMask("linear")
    const name = mask().name
    render(<MaskingPanel />)
    fireEvent.click(screen.getByRole("button", { name: `Hide mask ${name}` }))
    expect(mask().enabled).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: `Show mask ${name}` }))
    expect(mask().enabled).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: `Invert mask ${name}` }))
    expect(mask().invert).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: `Delete mask ${name}` }))
    expect(ed().masks).toHaveLength(0)
    expect(ed().activeMaskId).toBeNull()
    expect(labels().at(-1)).toBe("Deleted mask")
  })

  it("edits an adjustment of the active mask through its number field and commits one history step", () => {
    ed().addMask("brush")
    render(<MaskingPanel />)
    expect(screen.getByRole("tab", { name: "Light" }).getAttribute("aria-selected")).toBe("true")
    typeInto(screen.getByRole("textbox", { name: "Exposure value" }), "1.5")
    expect(mask().adjustments.exposure).toBe(1.5)
    expect(labels().at(-1)).toBe("Mask Exposure +1.50")
  })

  it("resets a changed adjustment with its Reset button, and has none while at the neutral value", () => {
    ed().addMask("brush")
    render(<MaskingPanel />)
    expect(screen.getByRole("button", { name: "Reset Contrast" }).hasAttribute("disabled")).toBe(true)
    typeInto(screen.getByRole("textbox", { name: "Contrast value" }), "40")
    expect(mask().adjustments.contrast).toBe(40)
    expect(screen.getByRole("button", { name: "Reset Contrast" }).hasAttribute("disabled")).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: "Reset Contrast" }))
    expect(mask().adjustments.contrast).toBe(0)
    expect(labels().at(-1)).toBe("Mask Contrast 0")
  })

  it("switches between the Light, Color, Effects and Shape groups", () => {
    ed().addMask("brush")
    render(<MaskingPanel />)
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Light", "Color", "Effects", "Shape"])
    for (const [tab, field] of [
      ["Color", "Temp value"],
      ["Effects", "Clarity value"],
      ["Light", "Whites value"]
    ]) {
      fireEvent.click(screen.getByRole("tab", { name: tab }))
      expect(screen.getByRole("textbox", { name: field })).toBeTruthy()
    }
  })

  it("the Shape tab sets the density with a commit, and the brush's own controls change the shared brush", () => {
    ed().addMask("brush")
    render(<MaskingPanel compact />)
    fireEvent.click(screen.getByRole("tab", { name: "Shape" }))
    typeInto(screen.getByRole("textbox", { name: "Density value" }), "60")
    expect(mask().density).toBe(60)
    expect(labels().at(-1)).toBe("Mask Density 60")
    expect(screen.getByText("Paint with K")).toBeTruthy()

    fireEvent.click(screen.getByRole("switch", { name: "Erase" }))
    expect(ed().brushSettings.erase).toBe(true)
    for (const [name, key] of [
      ["Size", "size"],
      ["Feather", "feather"],
      ["Flow", "flow"]
    ] as const) {
      const before = ed().brushSettings[key]
      const slider = screen.getByRole("slider", { name })
      fireEvent.keyDown(slider, { key: "ArrowLeft" })
      frame()
      fireEvent.keyUp(slider, { key: "ArrowLeft" })
      expect(ed().brushSettings[key]).toBe(before - 1)
    }
  })

  it("the Shape tab of a radial mask has Feather and Angle sliders with history labels", () => {
    ed().addMask("radial")
    render(<MaskingPanel />)
    fireEvent.click(screen.getByRole("tab", { name: "Shape" }))
    typeInto(screen.getByRole("textbox", { name: "Feather value" }), "20")
    expect(mask()).toMatchObject({ feather: 20 })
    expect(labels().at(-1)).toBe("Mask Feather 20")
    typeInto(screen.getByRole("textbox", { name: "Angle value" }), "-30")
    expect(mask()).toMatchObject({ angle: -30 })
    expect(labels().at(-1)).toBe("Mask Angle -30°")
    expect(screen.getByRole("group", { name: "Gradient position and size" })).toBeTruthy()
  })

  it("only masks after the first can combine; the mode changes through the list as one undo step", async () => {
    ed().addMask("radial")
    ed().addMask("linear")
    unstubAllGlobals() // the list needs the real animation frames
    render(<MaskingPanel />)
    fireEvent.click(screen.getByRole("tab", { name: "Shape" }))
    expect(screen.getAllByText("Combine")).toHaveLength(1)
    fireEvent.click(screen.getByRole("combobox", { name: "Combine mode" }))
    const option = await screen.findByRole("option", { name: "Subtract" })
    fireEvent.pointerDown(option) // Base UI takes a mouse click only after the press started on the item
    fireEvent.click(option)
    await settle()
    expect(mask(1).combineMode).toBe("subtract")
    expect(labels().at(-1)).toBe("Mask Combine subtract")
  })

  it("a mask that combines into the group above shows its glyph and note and keeps only the Shape tab", () => {
    ed().addMask("radial")
    ed().addMask("linear")
    ed().updateMask(mask(1).id, { combineMode: "intersect" })
    render(<MaskingPanel />)
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Shape"])
    expect(screen.getByText("∩")).toBeTruthy()
    expect(screen.getByText(/Adjustments come from the group's base mask/)).toBeTruthy()
    // The first mask never combines, whatever its stored mode says.
    const first = screen.getByRole("button", { name: mask(0).name }).closest("li")!
    expect(within(first).queryByText("∩")).toBeNull()
  })

  it("a first mask stored as 'add' still starts its own group", () => {
    ed().addMask("radial")
    ed().updateMask(mask(0).id, { combineMode: "add" })
    render(<MaskingPanel />)
    expect(screen.getAllByRole("tab")).toHaveLength(4)
    expect(screen.queryByText("+")).toBeNull()
  })
})

describe("MaskGeometryFields", () => {
  it("edits the linear gradient position, direction and length and announces the commit", () => {
    ed().addMask("linear")
    render(<MaskGeometryFields mask={mask() as never} />)
    expect(screen.getByRole("textbox", { name: "X (%)" })).toHaveProperty("value", "50.0")
    typeInto(screen.getByRole("textbox", { name: "X (%)" }), "30")
    expect(mask()).toMatchObject({ x0: 0.3 })
    expect(labels().at(-1)).toBe("Mask x 30")
    expect(announce).toHaveBeenCalledWith("X 30%")
    typeInto(screen.getByRole("textbox", { name: "Y (%)" }), "20")
    expect(mask()).toMatchObject({ y0: 0.2 })
    const before = { ...mask() } as unknown as { x1: number }
    typeInto(screen.getByRole("textbox", { name: "Direction (°)" }), "0")
    expect((mask() as unknown as { y1: number }).y1).toBeCloseTo(0.2)
    expect((mask() as unknown as { x1: number }).x1).not.toBe(before.x1)
    typeInto(screen.getByRole("textbox", { name: "Feather (%)" }), "50")
    expect((mask() as unknown as { x1: number }).x1).toBeCloseTo(0.3 + 0.5 / 1.5)
  })

  it("edits the radial gradient centre and radii", () => {
    ed().addMask("radial")
    render(<MaskGeometryFields mask={mask() as never} />)
    typeInto(screen.getByRole("textbox", { name: "X (%)" }), "10")
    typeInto(screen.getByRole("textbox", { name: "Y (%)" }), "90")
    typeInto(screen.getByRole("textbox", { name: "Radius X (%)" }), "40")
    typeInto(screen.getByRole("textbox", { name: "Radius Y (%)" }), "35")
    expect(mask()).toMatchObject({ cx: 0.1, cy: 0.9, rx: 0.4, ry: 0.35 })
    expect(announce).toHaveBeenLastCalledWith("Radius Y 35%")
  })

  it("ignores a linear edit once the mask is no longer on the photo", () => {
    const stray = createMask("linear", [], "gone")
    render(<MaskGeometryFields mask={stray as never} />)
    typeInto(screen.getByRole("textbox", { name: "X (%)" }), "30")
    expect(ed().masks).toHaveLength(0)
  })
})

describe("SliderRow and BrushSlider", () => {
  it("a slider drag hides the mask overlay for exactly its length and commits once", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0,
      right: 200,
      width: 200,
      top: 0,
      bottom: 6,
      height: 6,
      x: 0,
      y: 0,
      toJSON: () => ({})
    })
    const onChange = vi.fn<(v: number) => void>()
    const onCommit = vi.fn<(v: number) => void>()
    render(
      <SliderRow
        label="Amount"
        value={0}
        min={0}
        max={100}
        step={1}
        decimals={0}
        onChange={onChange}
        onCommit={onCommit}
      />
    )
    const slider = screen.getByRole("slider", { name: "Amount" })
    expect(ed().suppressMaskOverlay).toBe(false)
    fireEvent.pointerDown(slider, { clientX: 100, pointerId: 1, button: 0 })
    expect(ed().suppressMaskOverlay).toBe(true)
    fireEvent.pointerMove(slider, { clientX: 150, pointerId: 1, buttons: 1 })
    frame()
    fireEvent.pointerUp(slider, { clientX: 150, pointerId: 1 })
    expect(ed().suppressMaskOverlay).toBe(false)
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalled()
  })

  it("a row without a neutral value has no reset button; a hint label shows its explanation on hover", async () => {
    render(
      <SliderRow
        label="Amount"
        hint="Strength of it"
        value={5}
        min={0}
        max={100}
        step={1}
        decimals={0}
        onChange={() => {}}
        onCommit={() => {}}
      />
    )
    expect(screen.queryByRole("button", { name: "Reset Amount" }) === null).toBe(true)
    fireEvent.mouseEnter(screen.getByText("Amount", { selector: "span.cursor-help" }))
    fireEvent.focus(screen.getByText("Amount", { selector: "span.cursor-help" }))
    expect((await screen.findAllByText("Strength of it")).length).toBeGreaterThan(0)
  })

  it("a row without a hint shows a plain label", () => {
    render(
      <SliderRow
        label="Amount"
        value={5}
        min={0}
        max={100}
        step={1}
        decimals={0}
        onChange={() => {}}
        onCommit={() => {}}
      />
    )
    expect(screen.getByText("Amount", { selector: "span.text-sm" })).toBeTruthy()
  })

  it("the brush slider shows the rounded value and reports changes", () => {
    const onChange = vi.fn<(v: number) => void>()
    render(<BrushSlider label="Size" hint="Brush size" value={80.4} min={5} max={300} onChange={onChange} />)
    expect(screen.getByText("80")).toBeTruthy()
    const slider = screen.getByRole("slider", { name: "Size" })
    fireEvent.keyDown(slider, { key: "ArrowRight" })
    frame()
    expect(onChange).toHaveBeenCalledWith(81)
  })
})

describe("useImageAspect", () => {
  const aspect = () => renderHook(() => useImageAspect()).result.current
  const setSize = (width: number, height: number) =>
    useAppStore.getState().catalog.updateImage("a", { dimensions: { width, height } })

  it("is the open photo's width over height", () => {
    setSize(4000, 2000)
    expect(aspect()).toBe(2)
  })

  it("swaps width and height when the photo is turned a quarter", () => {
    setSize(4000, 2000)
    ed().setAdjustment("geometry.rotate90", 90)
    expect(aspect()).toBe(0.5)
    ed().setAdjustment("geometry.rotate90", 180)
    expect(aspect()).toBe(2)
  })

  it("falls back to 3:2 for a photo with no size or no photo at all", () => {
    setSize(0, 0)
    expect(aspect()).toBe(1.5)
    useEditorStore.setState({ editingImageId: null })
    useAppStore.setState(s => void (s.catalog.activeImageId = null))
    expect(aspect()).toBe(1.5)
  })

  it("uses the catalog's active photo when none is open in the editor", () => {
    setSize(3000, 1000)
    useEditorStore.setState({ editingImageId: null })
    useAppStore.setState(s => void (s.catalog.activeImageId = "a"))
    expect(aspect()).toBe(3)
  })
})
