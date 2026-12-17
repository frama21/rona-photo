/** Keyboard of the crop tool: Enter applies, Escape reverts to the entry snapshot, arrows nudge and commit on release. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, renderHook } from "@testing-library/react"
import { resetStore } from "../../../../../test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../../../stores"
import { useCropKeyboard } from "../../../components/viewer/hooks/useCropKeyboard"

const ed = () => useEditorStore.getState()
const history = () =>
  useAppStore
    .getState()
    .catalog.images.find(i => i.id === "a")!
    .history.map(h => h.label)
const snapshot = { rect: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 }, angle: 3, enabled: false }

/** Presses a key on the window (or on `target`, which bubbles to it) and returns whether the page's default was kept. */
function press(
  type: "keydown" | "keyup",
  key: string,
  init: KeyboardEventInit = {},
  target: EventTarget = window
) {
  const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true, ...init })
  act(() => void target.dispatchEvent(event))
  return !event.defaultPrevented
}

function mount(dispW = 1000, dispH = 500) {
  return renderHook(() => useCropKeyboard(dispW, dispH, { current: snapshot }))
}

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  ed().setActiveTool("crop")
  ed().setAdjustment("crop.rect", { x: 0.2, y: 0.2, width: 0.4, height: 0.4 })
})
afterEach(cleanup)

describe("useCropKeyboard", () => {
  it("Enter applies the crop, records it and leaves the tool", () => {
    mount()
    expect(press("keydown", "Enter")).toBe(false)
    expect(ed().editSettings.crop.enabled).toBe(true)
    expect(ed().activeTool).toBe("none")
    expect(history()).toEqual(["Crop"])
  })

  it("Escape puts back the crop as it was when the tool opened and leaves the tool", () => {
    ed().setAdjustment("crop.angle", 10)
    ed().setAdjustment("crop.enabled", true)
    mount()
    expect(press("keydown", "Escape")).toBe(false)
    const crop = ed().editSettings.crop
    expect(crop.rect).toEqual(snapshot.rect)
    expect(crop.rect).not.toBe(snapshot.rect)
    expect([crop.angle, crop.enabled]).toEqual([3, false])
    expect(ed().activeTool).toBe("none")
  })

  it("an arrow nudges the rect by one display pixel, Shift by ten, and turns the crop on", () => {
    mount(1000, 500)
    expect(press("keydown", "ArrowRight")).toBe(false)
    expect(ed().editSettings.crop.rect.x).toBeCloseTo(0.201)
    expect(ed().editSettings.crop.enabled).toBe(true)
    press("keydown", "ArrowLeft", { shiftKey: true })
    expect(ed().editSettings.crop.rect.x).toBeCloseTo(0.191)
    press("keydown", "ArrowDown")
    expect(ed().editSettings.crop.rect.y).toBeCloseTo(0.202)
    press("keydown", "ArrowUp", { shiftKey: true })
    expect(ed().editSettings.crop.rect.y).toBeCloseTo(0.182)
  })

  it("keeps the nudged rect inside the photo", () => {
    ed().setAdjustment("crop.rect", { x: 0, y: 0, width: 0.4, height: 0.4 })
    mount()
    press("keydown", "ArrowLeft", { shiftKey: true })
    press("keydown", "ArrowUp", { shiftKey: true })
    expect(ed().editSettings.crop.rect.x).toBe(0)
    expect(ed().editSettings.crop.rect.y).toBe(0)
  })

  it("does not move when the display has no size yet", () => {
    mount(0, 0)
    press("keydown", "ArrowRight")
    press("keydown", "ArrowDown")
    expect(ed().editSettings.crop.rect).toMatchObject({ x: 0.2, y: 0.2 })
  })

  it("records one history entry when the arrow is released, and none for a key that did nothing", () => {
    mount()
    press("keyup", "ArrowRight")
    expect(history()).toEqual([])
    press("keydown", "ArrowRight")
    press("keydown", "ArrowRight")
    expect(history()).toEqual([])
    press("keyup", "Shift")
    expect(history()).toEqual([])
    press("keyup", "ArrowRight")
    press("keyup", "ArrowRight")
    expect(history()).toEqual(["Crop"])
  })

  it("leaves other keys alone", () => {
    mount()
    expect(press("keydown", "a")).toBe(true)
    expect(ed().editSettings.crop.rect).toMatchObject({ x: 0.2, y: 0.2 })
  })

  it.each([
    ["a text field", () => document.createElement("input")],
    ["a text area", () => document.createElement("textarea")],
    ["a button", () => document.createElement("button")],
    ["a dialog", () => Object.assign(document.createElement("div"), { role: "dialog" })],
    ["a list box", () => Object.assign(document.createElement("div"), { role: "listbox" })]
  ])("ignores keys typed in %s", (_name, make) => {
    const el = make()
    if (el instanceof HTMLDivElement) el.setAttribute("role", el.role!)
    document.body.append(el)
    mount()
    expect(press("keydown", "Enter", {}, el)).toBe(true)
    expect(press("keydown", "ArrowRight", {}, el)).toBe(true)
    expect(ed().activeTool).toBe("crop")
    expect(ed().editSettings.crop.rect.x).toBe(0.2)
    el.remove()
  })

  it("reads an editable element as a text field too", () => {
    const el = document.createElement("div")
    Object.defineProperty(el, "isContentEditable", { value: true })
    document.body.append(el)
    mount()
    expect(press("keydown", "Enter", {}, el)).toBe(true)
    expect(ed().activeTool).toBe("crop")
    el.remove()
  })

  it("stops listening when the tool goes away", () => {
    const { unmount } = mount()
    unmount()
    press("keydown", "Enter")
    press("keydown", "ArrowRight")
    expect(ed().activeTool).toBe("crop")
    expect(ed().editSettings.crop.rect.x).toBe(0.2)
    vi.restoreAllMocks()
  })
})
