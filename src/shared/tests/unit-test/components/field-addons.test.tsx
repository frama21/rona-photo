import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "bun:test"
import {
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/shared/components/ui"

describe("field icons and loading (Input, NumberField, Select)", () => {
  it("Input: markers are hidden from assistive tech, loading sets aria-busy and swaps the right icon for a spinner", () => {
    const { container } = render(
      <Input
        aria-label="Search"
        prependInnerIcon={<i data-testid="lens" />}
        appendInnerIcon={<i data-testid="end" />}
        loading
      />
    )
    expect(screen.getByLabelText("Search")).toHaveAttribute("aria-busy", "true")
    expect(screen.getByTestId("lens").closest("[aria-hidden]")).not.toBeNull()
    expect(screen.queryByTestId("end")).toBeNull()
    expect(container.querySelector('[class*="border-t-accent-strong"]')).not.toBeNull()
  })

  it("Input without icons renders the bare input (no wrapper)", () => {
    const { container } = render(<Input aria-label="Name" />)
    expect(container.firstElementChild?.tagName).toBe("INPUT")
  })

  it("NumberField: an outside icon sits beside the field", () => {
    render(
      <NumberField aria-label="Width" value={4} min={0} max={9} step={1} prependIcon={<i data-testid="out" />} />
    )
    expect(screen.getByTestId("out")).toBeInTheDocument()
    expect(screen.getByLabelText("Width")).toHaveValue("4")
  })

  it("Select: loading shows the spinner and aria-busy on the trigger", () => {
    const { container } = render(
      <Select value="a">
        <SelectTrigger aria-label="Pick" loading>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>
    )
    expect(screen.getByLabelText("Pick")).toHaveAttribute("aria-busy", "true")
    expect(container.querySelector('[class*="border-t-accent-strong"]')).not.toBeNull()
  })
})
