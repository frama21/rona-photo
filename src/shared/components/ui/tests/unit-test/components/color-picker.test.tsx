/** The custom colour picker: area, hue, chip, hex field and eyedropper; one commit per action, preview through onChange. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { hsvToHex, type HexColor } from "@/core/entities/label-color"
import { stubGetter, stubGlobal, unstubAllGlobals } from "@/test/globals"
import { ColorPicker } from "../../../ColorPicker"

let captured = false
beforeEach(() => {
  captured = false
  stubGetter(Element.prototype, "setPointerCapture", () => () => void (captured = true))
  stubGetter(Element.prototype, "releasePointerCapture", () => () => void (captured = false))
  stubGetter(Element.prototype, "hasPointerCapture", () => () => captured)
  stubGetter(HTMLElement.prototype, "getBoundingClientRect", () => () => ({
    left: 0,
    top: 0,
    width: 200,
    height: 100
  }))
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

const area = () => screen.getByRole("slider", { name: "Saturation and brightness" })
const hue = () => screen.getByRole("slider", { name: "Hue" })
const hexField = () => screen.getByRole("textbox", { name: "Hex" }) as HTMLInputElement
const setup = (value: HexColor = "#ff0000", extra: { onCancel?: () => void } = {}) => {
  const onChange = vi.fn()
  const onCommit = vi.fn()
  const view = render(
    <ColorPicker label="Label color" value={value} onChange={onChange} onCommit={onCommit} {...extra} />
  )
  return { onChange, onCommit, ...view }
}

describe("ColorPicker", () => {
  it("shows the colour in the area, the hue, the chip and the hex field, all named", () => {
    setup()
    expect(screen.getByRole("group", { name: "Label color" })).toBeInTheDocument()
    expect(area().getAttribute("aria-valuenow")).toBe("100")
    expect(area().getAttribute("aria-valuetext")).toBe("Saturation 100%, brightness 100%")
    expect(area().getAttribute("aria-roledescription")).toBe("2D slider")
    expect(hue().getAttribute("aria-valuenow")).toBe("0")
    expect(hue().getAttribute("aria-valuetext")).toBe("0°")
    expect(hexField().value).toBe("#ff0000")
    expect(screen.getByRole("group", { name: "Start color #ff0000, current color #ff0000" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Restore start color #ff0000" }).getAttribute("aria-disabled")).toBe(
      "true"
    )
  })

  it("starts from black when it is given something that is not a canonical hex", () => {
    setup("nope" as HexColor)
    expect(hexField().value).toBe("#000000")
  })

  it("previews while dragging the area, ignores other buttons and moves without a press, and commits once at the end", () => {
    const { onChange, onCommit } = setup()
    fireEvent.pointerDown(area(), { pointerId: 1, button: 2, clientX: 100, clientY: 50 })
    expect(captured).toBe(false)
    fireEvent.pointerMove(area(), { pointerId: 1, clientX: 100, clientY: 50 })
    fireEvent.pointerUp(area(), { pointerId: 1, clientX: 100, clientY: 50 })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.pointerDown(area(), { pointerId: 1, clientX: 100, clientY: 50 })
    expect(captured).toBe(true)
    expect(onChange).toHaveBeenLastCalledWith(hsvToHex({ h: 0, s: 0.5, v: 0.5 }))
    fireEvent.pointerMove(area(), { pointerId: 1, clientX: 400, clientY: -20 })
    expect(onChange).toHaveBeenLastCalledWith("#ff0000")
    fireEvent.pointerMove(area(), { pointerId: 1, clientX: 400, clientY: -20 })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(hexField().value).toBe("#ff0000")
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.pointerUp(area(), { pointerId: 1, clientX: 0, clientY: 100 })
    expect(captured).toBe(false)
    fireEvent.lostPointerCapture(area(), { pointerId: 1 })
    expect(onChange).toHaveBeenLastCalledWith("#000000")
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith("#000000")
  })

  it("drags the hue along the rail and keeps the hue when the colour turns grey", () => {
    const { onChange, onCommit } = setup()
    fireEvent.pointerDown(hue(), { pointerId: 1, clientX: 100 })
    expect(hue().getAttribute("aria-valuenow")).toBe("180")
    expect(onChange).toHaveBeenLastCalledWith("#00ffff")
    fireEvent.pointerUp(hue(), { pointerId: 1, clientX: 100 })
    fireEvent.lostPointerCapture(hue(), { pointerId: 1 })
    expect(onCommit).toHaveBeenCalledWith("#00ffff")
    fireEvent.change(hexField(), { target: { value: "#808080" } })
    expect(hue().getAttribute("aria-valuenow")).toBe("180")
  })

  it("moves the area by keyboard, ten at a time with Shift, and commits on Enter", () => {
    const { onChange, onCommit } = setup("#800000")
    expect(fireEvent.keyDown(area(), { key: "ArrowLeft" })).toBe(false)
    expect(area().getAttribute("aria-valuenow")).toBe("99")
    expect(onChange).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(area(), { key: "ArrowDown", shiftKey: true })
    expect(area().getAttribute("aria-valuetext")).toBe("Saturation 99%, brightness 40%")
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.keyDown(area(), { key: "Enter" })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(fireEvent.keyDown(area(), { key: "a" })).toBe(true)
  })

  it("commits a keyboard change when focus leaves the area, and only a change", () => {
    const { onCommit } = setup()
    fireEvent.blur(area())
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.keyDown(area(), { key: "ArrowLeft" })
    fireEvent.blur(area())
    fireEvent.blur(area())
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it("moves the hue by keyboard and commits on Enter or when focus leaves", () => {
    const { onCommit } = setup()
    expect(fireEvent.keyDown(hue(), { key: "ArrowRight" })).toBe(false)
    fireEvent.keyDown(hue(), { key: "PageUp" })
    expect(hue().getAttribute("aria-valuenow")).toBe("11")
    fireEvent.keyDown(hue(), { key: "Enter" })
    expect(onCommit).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(hue(), { key: "End" })
    fireEvent.blur(hue())
    expect(onCommit).toHaveBeenCalledTimes(2)
    expect(hue().getAttribute("aria-valuetext")).toBe("360°")
    expect(fireEvent.keyDown(hue(), { key: "x" })).toBe(true)
  })

  it("previews a typed hex (3 or 6 digits, with or without #) and commits it on Enter", () => {
    const { onChange, onCommit } = setup()
    fireEvent.change(hexField(), { target: { value: "0f0" } })
    expect(onChange).toHaveBeenLastCalledWith("#00ff00")
    expect(hexField().value).toBe("0f0")
    expect(onCommit).not.toHaveBeenCalled()
    expect(fireEvent.keyDown(hexField(), { key: "Enter" })).toBe(false)
    expect(onCommit).toHaveBeenCalledWith("#00ff00")
    expect(hexField().value).toBe("#00ff00")
    expect(fireEvent.keyDown(hexField(), { key: "a" })).toBe(true)
  })

  it("says so for a wrong hex without touching the colour, and not for a half-typed one", () => {
    const { onChange, onCommit } = setup()
    fireEvent.change(hexField(), { target: { value: "#ab" } })
    expect(hexField().getAttribute("aria-invalid")).toBeNull()
    expect(screen.queryByText("Invalid hex")).toBeNull()
    fireEvent.keyDown(hexField(), { key: "Enter" })
    expect(screen.getByText("Invalid hex")).toBeInTheDocument()
    expect(hexField().getAttribute("aria-invalid")).toBe("true")
    expect(hexField().getAttribute("aria-describedby")).toBe(screen.getByText("Invalid hex").id)
    fireEvent.change(hexField(), { target: { value: "#abc" } })
    expect(screen.queryByText("Invalid hex")).toBeNull()
    fireEvent.change(hexField(), { target: { value: "#12g" } })
    expect(screen.getByText("Invalid hex")).toBeInTheDocument()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onCommit).not.toHaveBeenCalled()
    expect(area().getAttribute("aria-valuenow")).toBe("17")
    fireEvent.blur(hexField())
    expect(hexField().value).toBe("#aabbcc")
    expect(screen.queryByText("Invalid hex")).toBeNull()
  })

  it("takes the start colour back from the left half of the chip, once the colour has moved", () => {
    const { onChange, onCommit } = setup()
    const restore = () => screen.getByRole("button", { name: "Restore start color #ff0000" })
    fireEvent.click(restore())
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.change(hexField(), { target: { value: "#0000ff" } })
    expect(screen.getByRole("group", { name: "Start color #ff0000, current color #0000ff" })).toBeInTheDocument()
    expect(restore().getAttribute("aria-disabled")).toBe("false")
    fireEvent.click(restore())
    expect(onChange).toHaveBeenLastCalledWith("#ff0000")
    expect(onCommit).toHaveBeenCalledWith("#ff0000")
    expect(hexField().value).toBe("#ff0000")
  })

  it("follows a new value from its owner, and ignores one it already shows", () => {
    const { rerender, onChange, onCommit } = setup()
    rerender(<ColorPicker label="Label color" value="#0000ff" onChange={onChange} onCommit={onCommit} />)
    expect(hexField().value).toBe("#0000ff")
    fireEvent.change(hexField(), { target: { value: "#00ff00" } })
    rerender(<ColorPicker label="Label color" value="#00ff00" onChange={onChange} onCommit={onCommit} />)
    expect(hexField().value).toBe("#00ff00")
    expect(screen.getByRole("group", { name: "Start color #ff0000, current color #00ff00" })).toBeInTheDocument()
  })

  it("works without an onChange", () => {
    render(<ColorPicker label="Label color" value="#ff0000" onCommit={() => {}} />)
    fireEvent.keyDown(area(), { key: "ArrowLeft" })
    expect(area().getAttribute("aria-valuenow")).toBe("99")
  })

  it("hands Escape to the owner from anywhere in the card, and leaves it alone otherwise", () => {
    const onCancel = vi.fn()
    setup("#ff0000", { onCancel })
    expect(fireEvent.keyDown(hexField(), { key: "Escape" })).toBe(false)
    expect(onCancel).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(hexField(), { key: "a" })
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it("lets Escape through when nobody listens for it", () => {
    setup()
    expect(fireEvent.keyDown(hexField(), { key: "Escape" })).toBe(true)
  })

  describe("eyedropper", () => {
    it("is not offered where the browser has none", () => {
      setup()
      expect(screen.queryByRole("button", { name: "Pick a color from the screen" })).toBeNull()
    })

    const stubDropper = (open: () => Promise<{ sRGBHex: string }>) => {
      stubGlobal(
        "EyeDropper",
        class {
          open = open
        }
      )
    }
    const pick = async () => {
      await act(
        async () => void fireEvent.click(screen.getByRole("button", { name: "Pick a color from the screen" }))
      )
    }

    it("takes the picked colour and commits it at once", async () => {
      stubDropper(async () => ({ sRGBHex: "#00FF00" }))
      const { onChange, onCommit } = setup()
      await pick()
      expect(onChange).toHaveBeenLastCalledWith("#00ff00")
      expect(onCommit).toHaveBeenCalledWith("#00ff00")
      expect(hexField().value).toBe("#00ff00")
    })

    it("changes nothing when the user cancels or the result is not a colour", async () => {
      stubDropper(async () => {
        throw new Error("cancelled")
      })
      const { onChange, onCommit } = setup()
      await pick()
      stubDropper(async () => ({ sRGBHex: "not a colour" }))
      await pick()
      expect(onChange).not.toHaveBeenCalled()
      expect(onCommit).not.toHaveBeenCalled()
    })
  })
})
