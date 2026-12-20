/** SwatchPicker: radio swatches, and the custom cell that opens the colour picker in a popover. */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { useState } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { SwatchPicker } from "../../../SwatchPicker"

afterEach(cleanup)

const options = [
  { value: "none", label: "No color" },
  { value: "red", label: "Red", color: "var(--label-red)" }
]
const trigger = (name = "Custom color") => screen.getByRole("button", { name })
const open = async (name?: string) => {
  fireEvent.click(trigger(name))
  return screen.findByRole("dialog", { name: "Custom color" })
}
/** A parent that stores what the picker reports, as the catalog does. */
function Owner({ start, onChange }: Readonly<{ start: string; onChange: (v: string) => void }>) {
  const [v, setV] = useState(start)
  return (
    <SwatchPicker
      label="Label"
      options={options}
      value={v}
      onChange={n => {
        onChange(n)
        setV(n)
      }}
      custom
    />
  )
}
const hexField = () => screen.getByRole("textbox", { name: "Hex" })

describe("SwatchPicker", () => {
  it("is one line of 22 px circles when compact, and keeps its swatches and custom cell", () => {
    render(
      <SwatchPicker label="Label" options={options} value="#14b8a6" onChange={() => undefined} custom compact />
    )
    const group = screen.getByRole("group", { name: "Label" })
    expect(group.className).toContain("justify-between")
    expect(group.className).not.toContain("flex-wrap")
    expect(screen.getByRole("radio", { name: "Red" }).parentElement?.className).toContain("size-[22px]")
    expect(trigger("Custom color #14b8a6")).toBeInTheDocument()
    cleanup()
    render(<SwatchPicker label="Label" options={options} value="red" onChange={() => undefined} custom compact />)
    expect(trigger()).toBeInTheDocument()
  })

  it("is a radio group of its swatches, the chosen one checked, a click reporting the value", () => {
    const onChange = vi.fn()
    render(<SwatchPicker label="Label" options={options} value="red" onChange={onChange} />)
    expect(screen.getByRole("group", { name: "Label" })).toBeInTheDocument()
    expect((screen.getByRole("radio", { name: "Red" }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole("radio", { name: "No color" }))
    expect(onChange).toHaveBeenCalledWith("none")
    expect(screen.queryByRole("button", { name: "Custom color" })).toBeNull()
  })

  it("greys the swatches out when disabled", () => {
    render(<SwatchPicker label="Label" options={options} value="none" onChange={() => {}} disabled custom />)
    expect((screen.getByRole("radio", { name: "Red" }) as HTMLInputElement).disabled).toBe(true)
    expect((trigger() as HTMLButtonElement).disabled).toBe(true)
  })

  describe("custom cell", () => {
    it("is a rainbow ring while no custom colour is chosen, and none of the radios is checked by a hex", () => {
      render(<SwatchPicker label="Label" options={options} value="red" onChange={() => {}} custom />)
      expect(trigger().getAttribute("aria-haspopup")).toBe("dialog")
      expect(trigger().getAttribute("aria-expanded")).toBe("false")
      expect(trigger().nextElementSibling?.className).not.toContain("shadow-[0_0_0_2px_var(--bg)")
    })

    it("shows a chosen hex inside the ring, named by it, selected, with no radio checked", () => {
      render(<SwatchPicker label="Label" options={options} value="#14b8a6" onChange={() => {}} custom />)
      expect(trigger("Custom color #14b8a6")).toBeInTheDocument()
      const dot = trigger("Custom color #14b8a6").nextElementSibling as HTMLElement
      expect(dot.className).toContain("0_0_0_4px_var(--fg)")
      expect((dot.querySelector("span[style]") as HTMLElement).style.background).toBe("#14b8a6")
      expect(screen.getAllByRole("radio").filter(r => (r as HTMLInputElement).checked)).toHaveLength(0)
    })

    it("opens the picker on a teal start, previews without saving, and saves the colour at once on commit", async () => {
      const onChange = vi.fn()
      render(<SwatchPicker label="Label" options={options} value="none" onChange={onChange} custom />)
      await open()
      expect(trigger().getAttribute("aria-expanded")).toBe("true")
      expect(screen.getByRole("group", { name: "Custom color" })).toBeInTheDocument()
      expect((hexField() as HTMLInputElement).value).toBe("#14b8a6")
      fireEvent.change(hexField(), { target: { value: "#ff0000" } })
      expect(onChange).not.toHaveBeenCalled()
      expect(trigger("Custom color #ff0000")).toBeInTheDocument()
      fireEvent.keyDown(hexField(), { key: "Enter" })
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith("#ff0000")
    })

    it("opens on the colour already chosen", async () => {
      render(<SwatchPicker label="Label" options={options} value="#336699" onChange={() => {}} custom />)
      await open("Custom color #336699")
      expect((hexField() as HTMLInputElement).value).toBe("#336699")
    })

    it("saves a previewed colour that was not committed when the popover closes", async () => {
      const onChange = vi.fn()
      render(<SwatchPicker label="Label" options={options} value="none" onChange={onChange} custom />)
      await open()
      fireEvent.change(hexField(), { target: { value: "#00ff00" } })
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.click(trigger("Custom color #00ff00"))
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith("#00ff00")
      await act(async () => {})
      expect(screen.queryByRole("dialog")).toBeNull()
    })

    it("closes without saving when nothing was changed", async () => {
      const onChange = vi.fn()
      render(<SwatchPicker label="Label" options={options} value="none" onChange={onChange} custom />)
      await open()
      fireEvent.click(trigger())
      expect(onChange).not.toHaveBeenCalled()
      expect(screen.queryByRole("dialog")).toBeNull()
    })

    it("on Escape drops the uncommitted preview, closes, and saves nothing", async () => {
      const onChange = vi.fn()
      render(<SwatchPicker label="Label" options={options} value="red" onChange={onChange} custom />)
      const dialog = await open()
      fireEvent.change(hexField(), { target: { value: "#00ff00" } })
      fireEvent.keyDown(dialog, { key: "Escape" })
      expect(onChange).not.toHaveBeenCalled()
      expect(screen.queryByRole("dialog")).toBeNull()
      expect(trigger("Custom color")).toBeInTheDocument()
    })

    it("marks Escape as used when it comes from inside the picker, so a panel around it stays open", async () => {
      render(<SwatchPicker label="Label" options={options} value="red" onChange={() => {}} custom />)
      await open()
      expect(fireEvent.keyDown(hexField(), { key: "Escape" })).toBe(false)
      expect(screen.queryByRole("dialog")).toBeNull()
    })

    it("on Escape after a commit keeps the committed colour", async () => {
      const onChange = vi.fn()
      render(<Owner start="red" onChange={onChange} />)
      const dialog = await open()
      fireEvent.change(hexField(), { target: { value: "#00ff00" } })
      fireEvent.keyDown(hexField(), { key: "Enter" })
      expect(trigger("Custom color #00ff00")).toBeInTheDocument()
      fireEvent.keyDown(dialog, { key: "Escape" })
      expect(screen.queryByRole("dialog")).toBeNull()
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenLastCalledWith("#00ff00")
      expect(trigger("Custom color #00ff00")).toBeInTheDocument()
    })

    it("shows a committed hex that the owner stores as the chosen colour", async () => {
      render(<Owner start="none" onChange={() => {}} />)
      await open()
      fireEvent.change(hexField(), { target: { value: "#123456" } })
      fireEvent.keyDown(hexField(), { key: "Enter" })
      expect(trigger("Custom color #123456")).toBeInTheDocument()
    })
  })
})
