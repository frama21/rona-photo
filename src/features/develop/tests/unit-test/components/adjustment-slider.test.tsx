/** One adjustment row: slider + number box + reset, with live edits, one history step per gesture, log tracks and units. */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { COLOR_PARAMS, LIGHT_PARAMS } from "@/core/entities/edit-settings"
import { resetStore } from "@/test/store-test-utils"
import { useEditorStore } from "../../../stores"
import { AdjustmentSlider } from "../../../components/edit-panel/components/AdjustmentSlider"
import type { SliderDisplay } from "../../../components/edit-panel/types"

const ed = () => useEditorStore.getState()
const record = () => resetStoreRef.getState().catalog.images.find(i => i.id === "a")!
let resetStoreRef: ReturnType<typeof resetStore>
const exposure = LIGHT_PARAMS.exposure!
const temp = COLOR_PARAMS.temp!

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(
    cb => setTimeout(() => cb(0), 16) as unknown as number
  )
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => clearTimeout(id))
  resetStoreRef = resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const frame = () => act(() => void vi.advanceTimersByTime(20))
const slider = (name: string) => screen.getByRole("slider", { name })
/** A full key press on a slider: step on the next frame, commit on release. */
const press = (el: HTMLElement, key: string, init: object = {}) => {
  fireEvent.keyDown(el, { key, ...init })
  frame()
  fireEvent.keyUp(el, { key })
  frame()
}

describe("AdjustmentSlider", () => {
  it("a key step live-edits the setting and commits one labelled history step", () => {
    render(<AdjustmentSlider label="Exposure" path="exposure" meta={exposure} />)
    press(slider("Exposure"), "ArrowRight")
    expect(ed().editSettings.exposure).toBe(exposure.defaultValue + exposure.step)
    expect(record().history.map(h => h.label)).toEqual([expect.stringMatching(/^Exposure \+/)])
  })

  it("uses the historyLabel for the history entry when given", () => {
    render(<AdjustmentSlider label="Exposure" path="exposure" meta={exposure} historyLabel="Brightness" />)
    press(slider("Exposure"), "ArrowRight")
    expect(record().history[0]?.label).toMatch(/^Brightness \+/)
  })

  it("the number box edits the setting and commits on Enter", () => {
    render(<AdjustmentSlider label="Exposure" path="exposure" meta={exposure} />)
    const box = screen.getByRole("textbox", { name: /Exposure/ })
    fireEvent.focus(box)
    fireEvent.change(box, { target: { value: "1" } })
    frame()
    expect(ed().editSettings.exposure).toBe(1)
    fireEvent.keyDown(box, { key: "Enter" })
    expect(record().history).toHaveLength(1)
  })

  it("Reset shows only once the value changed, restores the default and commits a Reset step", () => {
    render(<AdjustmentSlider label="Exposure" path="exposure" meta={exposure} />)
    const reset = () => screen.getByRole("button", { name: /Reset Exposure/ })
    expect(reset().hasAttribute("disabled")).toBe(true)
    act(() => ed().setAdjustment("exposure", 1.5))
    expect(reset().hasAttribute("disabled")).toBe(false)
    fireEvent.click(reset())
    expect(ed().editSettings.exposure).toBe(exposure.defaultValue)
    expect(record().history.map(h => h.label)).toEqual(["Reset Exposure"])
    expect(reset().hasAttribute("disabled")).toBe(true)
  })

  it("a disabled row ignores keys and never counts as modified", () => {
    act(() => ed().setAdjustment("exposure", 1.5))
    render(<AdjustmentSlider label="Exposure" path="exposure" meta={exposure} disabled />)
    press(slider("Exposure"), "ArrowRight")
    expect(ed().editSettings.exposure).toBe(1.5)
    expect(screen.getByRole("button", { name: /Reset Exposure/ }).hasAttribute("disabled")).toBe(true)
  })

  it("describes the value with its unit for assistive tech", () => {
    render(<AdjustmentSlider label="Temp" path="temp" meta={temp} />)
    expect(slider("Temp").getAttribute("aria-valuetext")).toMatch(/5,?500 K$/)
  })

  describe("log track (Temp)", () => {
    it("moves along the logarithm: a bigger step on the track lands on a multiple of the meta step", () => {
      render(<AdjustmentSlider label="Temp" path="temp" meta={temp} curve="log" />)
      const track = slider("Temp")
      // The track position of 5500 K is log-scaled between 2000 and 50000 K, not the Kelvin itself.
      expect(Number(track.getAttribute("aria-valuenow"))).toBeLessThan(1000)
      expect(Number(track.getAttribute("aria-valuenow"))).toBeGreaterThan(300)
      press(track, "ArrowRight", { shiftKey: true })
      const kelvin = ed().editSettings.temp
      expect(kelvin).toBeGreaterThan(temp.defaultValue)
      expect(kelvin % temp.step).toBe(0)
      expect(track.getAttribute("aria-valuetext")).toContain(" K")
      expect(record().history[0]?.label).toMatch(/^Temp \+?\d/)
    })

    it("clamps to the range of the setting at the end of the track", () => {
      render(<AdjustmentSlider label="Temp" path="temp" meta={temp} curve="log" />)
      press(slider("Temp"), "End")
      expect(ed().editSettings.temp).toBe(temp.max)
    })

    it("converts through a display mapping in both directions", () => {
      // Shown in tenths of Kelvin-ish units: stored = shown * 10.
      const display: SliderDisplay = { toDisplay: v => v / 10, fromDisplay: d => d * 10, min: 200, max: 5000 }
      render(<AdjustmentSlider label="Temp" path="temp" meta={temp} curve="log" display={display} />)
      const track = slider("Temp")
      expect(track.getAttribute("aria-valuetext")).toMatch(/^550 K$/)
      press(track, "End")
      expect(ed().editSettings.temp).toBe(50000)
      fireEvent.change(screen.getByRole("textbox", { name: /Temp/ }), { target: { value: "600" } })
      frame()
      fireEvent.keyDown(screen.getByRole("textbox", { name: /Temp/ }), { key: "Enter" })
      expect(ed().editSettings.temp).toBe(6000)
    })
  })

  it("paints a gradient behind the track when given one, and shows the leading marker", () => {
    const { container } = render(
      <AdjustmentSlider
        label="Tint"
        path="tint"
        meta={COLOR_PARAMS.tint!}
        trackGradient="linear-gradient(red, blue)"
        leading={<i data-testid="swatch" />}
      />
    )
    expect(screen.getByTestId("swatch")).toBeTruthy()
    const gradient = container.querySelector<HTMLElement>("[aria-hidden='true'][style]")
    expect(gradient?.style.background).toContain("linear-gradient")
  })
})
