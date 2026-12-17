/** The crop tool on the viewer: drag zones, handles, straightening, keyboard nudges and the floating toolbar. */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { getAnnouncerState, resetAnnouncer } from "@/shared/components/a11y/services/announcer.service"
import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { CropOverlay } from "../../../components/viewer/components/CropOverlay"
import { CropChrome } from "../../../components/viewer/components/CropChrome"
import { CropToolbar } from "../../../components/viewer/components/CropToolbar"

const W = 800
const H = 400

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
  resetAnnouncer()
  const e = useEditorStore.getState()
  e.openInEditor("a")
  e.setActiveTool("crop")
  e.setAdjustment("crop.aspectRatio", "free")
  e.setAdjustment("crop.rect", { x: 0.25, y: 0.25, width: 0.5, height: 0.5 })
})
afterEach(cleanup)

const editor = () => useEditorStore.getState()
const crop = () => editor().editSettings.crop
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 20)))
const labels = () => useAppStore.getState().catalog.images[0].history.map(h => h.label)

function overlay() {
  const view = render(<CropOverlay dispW={W} dispH={H} imageAspect={2} />)
  const root = view.container.firstElementChild as HTMLElement
  root.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H }) as DOMRect
  const fire = (
    el: Element,
    type: "pointerDown" | "pointerMove" | "pointerUp",
    x: number,
    y: number,
    button = 0
  ) => act(() => void fireEvent[type](el, { clientX: x, clientY: y, button, pointerId: 1 }))
  return { ...view, root, fire }
}

describe("CropOverlay chrome", () => {
  it("lays out the rect, eight labelled handles and the hint", () => {
    overlay()
    for (const n of [
      "top-left corner",
      "top edge",
      "top-right corner",
      "right edge",
      "bottom-right corner",
      "bottom edge",
      "bottom-left corner",
      "left edge"
    ])
      expect(screen.getByRole("button", { name: `Resize crop, ${n}` })).toBeTruthy()
    expect(screen.getByText("Drag outside the crop to straighten").className).toContain("opacity-100")
    const nw = screen.getByRole("button", { name: "Resize crop, top-left corner" })
    expect([nw.style.left, nw.style.top]).toEqual(["200px", "100px"])
    const se = screen.getByRole("button", { name: "Resize crop, bottom-right corner" })
    expect([se.style.left, se.style.top]).toEqual(["600px", "300px"])
  })

  it("hides the hint once it was seen and draws the chosen composition guide", () => {
    useDevelopUiStore.getState().markStraightenHintSeen()
    useAppStore.getState().ui.setCropGuide("center")
    const { container } = overlay()
    expect(screen.getByText("Drag outside the crop to straighten").className).toContain("opacity-0")
    expect(container.querySelectorAll("svg line")).toHaveLength(2)
  })

  it("thirds guide draws four lines", () => {
    useAppStore.getState().ui.setCropGuide("thirds")
    const { container } = overlay()
    expect(container.querySelectorAll("svg line")).toHaveLength(4)
  })
})

describe("moving and resizing", () => {
  it("dragging inside the rect moves it and records one Crop step", () => {
    const { container, fire } = overlay()
    const move = container.querySelector(".cursor-move") as Element
    fire(move, "pointerDown", 400, 200)
    expect(editor().interactions).toBe(1)
    fire(move, "pointerMove", 480, 240)
    expect(crop().enabled).toBe(true)
    expect(crop().rect.x).toBeCloseTo(0.35)
    expect(crop().rect.y).toBeCloseTo(0.35)
    fire(move, "pointerUp", 480, 240)
    expect(editor().interactions).toBe(0)
    expect(labels().at(-1)).toBe("Crop")
  })

  it("dragging the right handle widens the rect only", () => {
    const { fire, root } = overlay()
    const handle = screen.getByRole("button", { name: "Resize crop, right edge" })
    fire(handle, "pointerDown", 600, 200)
    fire(root, "pointerMove", 680, 200)
    expect(crop().rect.width).toBeCloseTo(0.6)
    expect(crop().rect.x).toBeCloseTo(0.25)
    fire(root, "pointerUp", 680, 200)
    expect(labels().at(-1)).toBe("Crop")
  })

  it("the invisible edge zones resize too", () => {
    const { container, fire, root } = overlay()
    const top = container.querySelector("div.cursor-ns-resize") as Element
    fire(top, "pointerDown", 400, 100)
    fire(root, "pointerMove", 400, 60)
    expect(crop().rect.y).toBeCloseTo(0.15)
    fire(root, "pointerUp", 400, 60)
  })

  it("a press that never moves records nothing", () => {
    const { container, fire } = overlay()
    const before = labels().length
    const move = container.querySelector(".cursor-move") as Element
    fire(move, "pointerDown", 400, 200)
    fire(move, "pointerUp", 400, 200)
    expect(labels()).toHaveLength(before)
    expect(crop().enabled).toBe(false)
  })

  it("ignores other mouse buttons and moves with no drag", () => {
    const { container, fire, root } = overlay()
    const move = container.querySelector(".cursor-move") as Element
    fire(move, "pointerDown", 400, 200, 2)
    fire(root, "pointerDown", 10, 10, 2)
    fire(root, "pointerMove", 500, 300)
    expect(editor().interactions).toBe(0)
    expect(crop().rect.x).toBe(0.25)
  })

  it("an unmount in the middle of a drag ends the running interaction", () => {
    const { container, fire, unmount } = overlay()
    fire(container.querySelector(".cursor-move") as Element, "pointerDown", 400, 200)
    expect(editor().interactions).toBe(1)
    unmount()
    expect(editor().interactions).toBe(0)
  })

  it("losing pointer capture ends the running interaction", () => {
    const { container, fire, root } = overlay()
    fire(container.querySelector(".cursor-move") as Element, "pointerDown", 400, 200)
    act(() => void fireEvent.lostPointerCapture(root))
    expect(editor().interactions).toBe(0)
  })
})

describe("straightening", () => {
  it("dragging outside the rect turns the photo with a live angle badge and fine grid, then records Straighten", () => {
    const { root, fire, container } = overlay()
    fire(root, "pointerDown", 100, 50)
    expect(screen.getByText(/^\+?0\.0°$/)).toBeTruthy()
    fire(root, "pointerMove", 200, 60)
    expect(crop().angle).toBeCloseTo(15)
    expect(crop().enabled).toBe(true)
    expect(screen.getByText("+15.0°")).toBeTruthy()
    // rect is 400 x 200 px: 16 vertical and 8 horizontal fine lines
    expect(container.querySelectorAll("div.w-px")).toHaveLength(16)
    expect(container.querySelectorAll("div.h-px")).toHaveLength(8)
    expect(useDevelopUiStore.getState().straightenHintSeen).toBe(true)
    expect(screen.getByText("Drag outside the crop to straighten").className).toContain("opacity-0")
    fire(root, "pointerUp", 200, 60)
    expect(labels().at(-1)).toBe("Straighten")
    expect(screen.queryByText("+15.0°")).toBeNull()
    expect(container.querySelectorAll("div.w-px")).toHaveLength(0)
  })

  it("clamps the angle to 45 degrees in both directions", () => {
    const { root, fire } = overlay()
    fire(root, "pointerDown", 400, 50)
    fire(root, "pointerMove", 1400, 50)
    expect(crop().angle).toBe(45)
    fire(root, "pointerMove", -2000, 50)
    expect(crop().angle).toBe(-45)
    expect(screen.getByText(/45\.0°/).textContent).toMatch(/^[-−]45\.0°$/)
    fire(root, "pointerUp", -2000, 50)
  })

  it("a second straighten drag starts from the angle the first one left", () => {
    editor().setAdjustment("crop.angle", 10)
    const { root, fire } = overlay()
    fire(root, "pointerDown", 100, 50)
    fire(root, "pointerMove", 120, 50)
    expect(crop().angle).toBeCloseTo(13)
    fire(root, "pointerUp", 120, 50)
  })
})

describe("keyboard on the handles", () => {
  it("an arrow on the right handle grows the crop, announces it, and keyup records one step", () => {
    const { root } = overlay()
    const handle = screen.getByRole("button", { name: "Resize crop, right edge" })
    fireEvent.keyDown(handle, { key: "ArrowRight", shiftKey: true })
    expect(crop().rect.width).toBeCloseTo(0.5 + 10 / W)
    expect(crop().enabled).toBe(true)
    expect(getAnnouncerState().polite).toContain("Crop")
    const before = labels().length
    fireEvent.keyUp(handle, { key: "Shift" })
    expect(labels()).toHaveLength(before)
    fireEvent.keyUp(handle, { key: "ArrowRight" })
    expect(labels().at(-1)).toBe("Crop")
    fireEvent.keyUp(root, { key: "ArrowRight" })
    expect(labels()).toHaveLength(before + 1)
  })

  it("keys that are not arrows leave the crop alone", () => {
    overlay()
    const handle = screen.getByRole("button", { name: "Resize crop, bottom edge" })
    fireEvent.keyDown(handle, { key: "a" })
    expect(crop().rect.height).toBe(0.5)
    expect(crop().enabled).toBe(false)
  })
})

describe("CropChrome edge cases", () => {
  it("collapses the dim bands and fine grid when the rect fills the stage or is empty", () => {
    const { container } = render(
      <CropChrome
        dispW={100}
        dispH={100}
        rx={0}
        ry={0}
        rw={0}
        rh={0}
        guideLines={[]}
        straightening
        badge={null}
        hintVisible
        onStartDrag={() => () => {}}
        onNudge={() => {}}
      />
    )
    expect(container.querySelectorAll("div.w-px, div.h-px")).toHaveLength(0)
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 1 1")
  })
})

describe("CropToolbar", () => {
  it("shows the current aspect and guide and applies a new aspect as one step", async () => {
    render(<CropToolbar imageAspect={2} />)
    const aspect = screen.getByRole("combobox", { name: "Crop aspect ratio" })
    fireEvent.click(aspect)
    const option = await screen.findByRole("option", { name: "1:1" })
    fireEvent.pointerDown(option)
    fireEvent.click(option)
    await settle()
    expect(crop().aspectRatio).toBe("1:1")
    expect(crop().enabled).toBe(true)
    // a square on a 2:1 photo: as tall as the photo, half as wide, centred
    expect(crop().rect.width).toBeCloseTo(0.5)
    expect(crop().rect.height).toBeCloseTo(1)
    expect(labels().at(-1)).toBe("Crop Aspect 1:1")
  })

  it("changing the guide is a viewing preference, not an edit", async () => {
    render(<CropToolbar imageAspect={2} />)
    const before = labels().length
    fireEvent.click(screen.getByRole("combobox", { name: "Crop overlay guide" }))
    const option = await screen.findByRole("option", { name: "Golden ratio" })
    fireEvent.pointerDown(option)
    fireEvent.click(option)
    await settle()
    expect(useAppStore.getState().ui.cropGuide).toBe("golden")
    expect(labels()).toHaveLength(before)
  })

  it("Reset restores the crop and Done commits it and leaves the tool", () => {
    editor().setAdjustment("crop.angle", 12)
    render(<CropToolbar imageAspect={2} />)
    fireEvent.click(screen.getByRole("button", { name: "Reset" }))
    expect(crop().angle).toBe(0)
    expect(crop().rect).toEqual({ x: 0, y: 0, width: 1, height: 1 })
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    expect(editor().activeTool).toBe("none")
    expect(crop().enabled).toBe(true)
    expect(labels().at(-1)).toBe("Crop")
  })
})
