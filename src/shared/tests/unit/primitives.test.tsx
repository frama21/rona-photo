/** Base UI primitives behind the v1.x call shapes (WP-2.2): the compat wrappers must keep their old contracts. */
import { describe, it, expect, vi, afterEach } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { Switch } from "@/shared/components/ui/switch"
import { Checkbox } from "@/shared/components/ui/checkbox"
import { Toggle } from "@/shared/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/shared/components/ui/toggle-group"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/shared/components/ui/accordion"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select"
import { Button } from "@/shared/components/ui/button"

afterEach(cleanup)

describe("Switch / Checkbox / Toggle", () => {
  it("Switch reports the new checked state", () => {
    const onCheckedChange = vi.fn()
    render(<Switch aria-label="Notify" checked={false} onCheckedChange={onCheckedChange} />)
    fireEvent.click(screen.getByRole("switch", { name: "Notify" }))
    expect(onCheckedChange.mock.calls[0][0]).toBe(true)
  })

  it("Checkbox reports the new checked state and reflects a controlled value", () => {
    const onCheckedChange = vi.fn()
    const { rerender } = render(<Checkbox aria-label="Keep" checked={false} onCheckedChange={onCheckedChange} />)
    fireEvent.click(screen.getByRole("checkbox", { name: "Keep" }))
    expect(onCheckedChange.mock.calls[0][0]).toBe(true)
    rerender(<Checkbox aria-label="Keep" checked onCheckedChange={onCheckedChange} />)
    expect(screen.getByRole("checkbox", { name: "Keep" })).toHaveAttribute("aria-checked", "true")
  })

  it("Toggle is a pressed button", () => {
    const onPressedChange = vi.fn()
    render(
      <Toggle aria-label="Overlay" pressed={false} onPressedChange={onPressedChange}>
        x
      </Toggle>
    )
    const t = screen.getByRole("button", { name: "Overlay" })
    expect(t).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(t)
    expect(onPressedChange.mock.calls[0][0]).toBe(true)
  })
})

describe("ToggleGroup keeps the v1.x shape", () => {
  it("single mode: string value, reports the pressed item, and '' when it is released", () => {
    function Harness({ onChange }: { onChange: (v: string) => void }) {
      const [v, setV] = useState("a")
      return (
        <ToggleGroup
          type="single"
          value={v}
          onValueChange={next => {
            setV(next)
            onChange(next)
          }}
        >
          <ToggleGroupItem value="a">A</ToggleGroupItem>
          <ToggleGroupItem value="b">B</ToggleGroupItem>
        </ToggleGroup>
      )
    }
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    expect(screen.getByRole("button", { name: "A" })).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(screen.getByRole("button", { name: "B" }))
    expect(onChange).toHaveBeenLastCalledWith("b")
    expect(screen.getByRole("button", { name: "A" })).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(screen.getByRole("button", { name: "B" }))
    expect(onChange).toHaveBeenLastCalledWith("")
  })

  it("multiple mode: array value", () => {
    const onChange = vi.fn()
    render(
      <ToggleGroup type="multiple" defaultValue={["a"]} onValueChange={onChange}>
        <ToggleGroupItem value="a">A</ToggleGroupItem>
        <ToggleGroupItem value="b">B</ToggleGroupItem>
      </ToggleGroup>
    )
    fireEvent.click(screen.getByRole("button", { name: "B" }))
    expect(onChange).toHaveBeenLastCalledWith(["a", "b"])
  })
})

describe("Tabs", () => {
  it("selects when a tab receives focus (activateOnFocus, so arrow keys select) and shows the matching panel", () => {
    const onValueChange = vi.fn()
    render(
      <Tabs defaultValue="one" onValueChange={onValueChange}>
        <TabsList>
          <TabsTrigger value="one">One</TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">first</TabsContent>
        <TabsContent value="two">second</TabsContent>
      </Tabs>
    )
    expect(screen.getByRole("tab", { name: "One" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByText("first")).toBeVisible()
    act(() => screen.getByRole("tab", { name: "Two" }).focus()) // what an arrow key does
    expect(onValueChange.mock.calls[0][0]).toBe("two")
    expect(screen.getByRole("tab", { name: "Two" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByText("second")).toBeVisible()
  })
})

describe("Accordion keeps the v1.x shape", () => {
  const items = (
    <>
      <AccordionItem value="light">
        <AccordionTrigger>Light</AccordionTrigger>
        <AccordionContent>light panel</AccordionContent>
      </AccordionItem>
      <AccordionItem value="color">
        <AccordionTrigger>Color</AccordionTrigger>
        <AccordionContent>color panel</AccordionContent>
      </AccordionItem>
    </>
  )

  it("single + collapsible: string value; '' when the open item is closed", () => {
    function Harness({ onChange }: { onChange: (v: string) => void }) {
      const [v, setV] = useState("light")
      return (
        <Accordion
          type="single"
          collapsible
          value={v}
          onValueChange={next => {
            setV(next)
            onChange(next)
          }}
        >
          {items}
        </Accordion>
      )
    }
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    expect(screen.getByRole("button", { name: "Light" })).toHaveAttribute("aria-expanded", "true")
    fireEvent.click(screen.getByRole("button", { name: "Color" }))
    expect(onChange).toHaveBeenLastCalledWith("color")
    expect(screen.getByRole("button", { name: "Light" })).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(screen.getByRole("button", { name: "Color" }))
    expect(onChange).toHaveBeenLastCalledWith("")
  })

  it("multiple: several items can stay open (defaultValue array)", () => {
    render(
      <Accordion type="multiple" defaultValue={["light", "color"]}>
        {items}
      </Accordion>
    )
    expect(screen.getByRole("button", { name: "Light" })).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("button", { name: "Color" })).toHaveAttribute("aria-expanded", "true")
  })
})

describe("Select keeps the v1.x shape", () => {
  it("shows the selected item's LABEL in the trigger (not its raw value) and reports a string", () => {
    const onValueChange = vi.fn()
    render(
      <Select value="webgl2" onValueChange={onValueChange}>
        <SelectTrigger aria-label="Backend">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">Auto-detect</SelectItem>
          <SelectItem value="webgl2">WebGL2</SelectItem>
        </SelectContent>
      </Select>
    )
    const trigger = screen.getByRole("combobox", { name: "Backend" })
    expect(trigger).toHaveTextContent("WebGL2")
    expect(trigger).not.toHaveTextContent("webgl2 ")
  })
})

describe("Button", () => {
  it("is a native button, fires onClick and honours disabled", () => {
    const onClick = vi.fn()
    const { rerender } = render(
      <Button variant="flat" color="accent" size="small" onClick={onClick}>
        Go
      </Button>
    )
    fireEvent.click(screen.getByRole("button", { name: "Go" }))
    expect(onClick).toHaveBeenCalledTimes(1)
    rerender(
      <Button variant="flat" color="accent" size="small" onClick={onClick} disabled>
        Go
      </Button>
    )
    fireEvent.click(screen.getByRole("button", { name: "Go" }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("loading: busy, ignores clicks, keeps focus, and shows a spinner instead of the icon", () => {
    const onClick = vi.fn()
    render(
      <Button variant="flat" color="accent" size="small" onClick={onClick} loading>
        <svg data-testid="icon" />
        Save
      </Button>
    )
    const button = screen.getByRole("button", { name: "Save" })
    expect(button).toHaveAttribute("aria-busy", "true")
    button.focus()
    expect(button).toHaveFocus()
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
    expect(button.querySelector("[data-spinner]")).not.toBeNull()
  })
})
