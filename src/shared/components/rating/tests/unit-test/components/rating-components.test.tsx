/** The catalog marks of a photo: star control, label dot, enhancement badge, thumbnail chips and the panel's controls. */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { makeImageRecord } from "@/test/factories"
import {
  CatalogChips,
  CatalogControls,
  ColorLabelDot,
  EnhancedBadge,
  RatingStars
} from "@/shared/components/rating"
import { labelFor } from "@/shared/components/rating/helpers/enhanced-badge.helpers"

afterEach(cleanup)

describe("RatingStars", () => {
  it("is a read-only picture, named by its rating, without an onChange or when read-only", () => {
    const { rerender } = render(<RatingStars rating={3} />)
    expect(screen.getByRole("img", { name: "3 of 5 stars" })).toBeInTheDocument()
    expect(screen.queryAllByRole("button")).toHaveLength(0)
    rerender(<RatingStars rating={2} onChange={vi.fn()} readOnly size="sm" />)
    expect(screen.getByRole("img", { name: "2 of 5 stars" })).toBeInTheDocument()
    expect(screen.queryAllByRole("button")).toHaveLength(0)
  })

  it("marks the stars up to the rating (filled) and leaves the rest empty, plain or coloured", () => {
    const { container, rerender } = render(<RatingStars rating={2} />)
    const filled = () =>
      [...container.querySelectorAll("svg")].map(s => s.getAttribute("class")?.includes("fill-current"))
    expect(filled()).toEqual([true, true, false, false, false])
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("text-rating-star")
    rerender(<RatingStars rating={2} plain />)
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("text-foreground")
  })

  it("sets the rating of the star clicked, and clears it when the current star is clicked again", () => {
    const onChange = vi.fn()
    render(<RatingStars rating={3} onChange={onChange} />)
    expect(screen.getByRole("group", { name: "Set rating" })).toBeInTheDocument()
    const pressed = screen.getAllByRole("button").map(b => b.getAttribute("aria-pressed"))
    expect(pressed).toEqual(["true", "true", "true", "false", "false"])
    fireEvent.click(screen.getByRole("button", { name: "Rate 5 stars" }))
    expect(onChange).toHaveBeenLastCalledWith(5)
    fireEvent.click(screen.getByRole("button", { name: "Rate 3 stars" }))
    expect(onChange).toHaveBeenLastCalledWith(0)
    fireEvent.click(screen.getByRole("button", { name: "Rate 1 star" }))
    expect(onChange).toHaveBeenLastCalledWith(1)
  })

  it("does not pass the click on to the thumbnail under it", () => {
    const outer = vi.fn()
    render(
      // oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- the thumbnail's click handler
      <div onClick={outer}>
        <RatingStars rating={0} onChange={vi.fn()} plain size="sm" />
      </div>
    )
    fireEvent.click(screen.getByRole("button", { name: "Rate 2 stars" }))
    expect(outer).not.toHaveBeenCalled()
  })
})

describe("ColorLabelDot", () => {
  it("renders nothing for no label", () => {
    const { container } = render(<ColorLabelDot label="none" />)
    expect(container.firstChild).toBeNull()
  })

  it("is a named, sized dot in the label's colour", () => {
    render(<ColorLabelDot label="red" size={12} />)
    const dot = screen.getByRole("img", { name: "Red label" })
    expect(dot.getAttribute("title")).toBe("Red label")
    expect(dot.getAttribute("class")).toContain("bg-label-red")
    expect([dot.style.width, dot.style.height]).toEqual(["12px", "12px"])
  })

  it("paints a custom colour inline, named by its hex", () => {
    render(<ColorLabelDot label="#14b8a6" />)
    const dot = screen.getByRole("img", { name: "#14b8a6 label" })
    expect(dot.style.backgroundColor).toBe("#14b8a6")
    expect(dot.getAttribute("class")).not.toContain("bg-label")
  })

  it("defaults to 8 px", () => {
    render(<ColorLabelDot label="blue" />)
    expect(screen.getByRole("img", { name: "Blue label" }).style.width).toBe("8px")
  })
})

describe("EnhancedBadge and labelFor", () => {
  const enhanced = { sourceId: "src", at: "2026-01-01T00:00:00.000Z" }
  it("renders nothing for a photo that was not enhanced", () => {
    const { container } = render(<EnhancedBadge />)
    expect(container.firstChild).toBeNull()
  })

  it("names the enhancement and keeps a caller's class", () => {
    render(<EnhancedBadge enhanced={{ ...enhanced, type: "denoise", strength: 40 }} className="mine" />)
    const badge = screen.getByRole("img", { name: "Enhanced: AI Denoise" })
    expect(badge.getAttribute("class")).toContain("mine")
  })

  it("words denoise, and super-resolution with or without its factor", () => {
    expect(labelFor({ ...enhanced, type: "denoise" })).toBe("Enhanced: AI Denoise")
    expect(labelFor({ ...enhanced, type: "superres", scale: 2 })).toBe("Enhanced: Super-Resolution 2×")
    expect(labelFor({ ...enhanced, type: "superres" })).toBe("Enhanced: Super-Resolution")
  })
})

describe("CatalogChips", () => {
  it("draws nothing for a photo without marks", () => {
    const { container } = render(<CatalogChips rating={0} colorLabel="none" flag="none" />)
    expect(container.firstChild).toBeNull()
  })

  it("shows one chip per mark, each named", () => {
    render(<CatalogChips rating={4} colorLabel="green" flag="pick" />)
    expect(screen.getByRole("img", { name: "4 stars" }).textContent).toBe("4")
    expect(screen.getByRole("img", { name: "Green label" })).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Picked" })).toBeInTheDocument()
  })

  it("shows a custom colour chip painted with the hex", () => {
    const { container } = render(<CatalogChips rating={0} colorLabel="#ff00aa" flag="none" />)
    expect(screen.getByRole("img", { name: "#ff00aa label" })).toBeInTheDocument()
    expect((container.querySelector(".rounded-full") as HTMLElement).style.background).toBe("#ff00aa")
  })

  it("shows a rejected flag and skips the marks that are not set", () => {
    render(<CatalogChips rating={0} colorLabel="none" flag="reject" />)
    expect(screen.getAllByRole("img").map(i => i.getAttribute("aria-label"))).toEqual(["Rejected"])
  })

  it("says one star in the singular", () => {
    render(<CatalogChips rating={1} colorLabel="none" flag="none" />)
    expect(screen.getByRole("img", { name: "1 star" })).toBeInTheDocument()
  })
})

describe("CatalogControls", () => {
  const image = makeImageRecord("a", { rating: 2, colorLabel: "blue", flag: "pick" })
  const setup = (locked = false) => {
    const handlers = { onRating: vi.fn(), onLabel: vi.fn(), onFlag: vi.fn() }
    render(<CatalogControls image={image} locked={locked} {...handlers} />)
    return handlers
  }

  it("shows the photo's rating, label and flag and reports each change", () => {
    const { onRating, onLabel, onFlag } = setup()
    expect(screen.getByRole("radio", { name: "Blue" }).hasAttribute("checked")).toBe(true)
    expect(screen.getByRole("button", { name: "Picked" }).getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(screen.getByRole("button", { name: "Rate 4 stars" }))
    expect(onRating).toHaveBeenCalledWith(4)
    fireEvent.click(screen.getByRole("radio", { name: "Red" }))
    expect(onLabel).toHaveBeenCalledWith("red")
    fireEvent.click(screen.getByRole("radio", { name: "No color" }))
    expect(onLabel).toHaveBeenLastCalledWith("none")
    fireEvent.click(screen.getByRole("button", { name: "Rejected" }))
    expect(onFlag).toHaveBeenCalledWith("reject")
  })

  it("offers a custom colour: the ring opens the picker and a committed colour is reported as a hex label", async () => {
    const { onLabel } = setup()
    fireEvent.click(screen.getByRole("button", { name: "Custom color" }))
    fireEvent.change(await screen.findByRole("textbox", { name: "Hex" }), { target: { value: "#ff8800" } })
    expect(onLabel).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Hex" }), { key: "Enter" })
    expect(onLabel).toHaveBeenCalledWith("#ff8800")
  })

  it("shows a photo's custom colour in the ring, with no preset checked", () => {
    render(
      <CatalogControls
        image={makeImageRecord("a", { colorLabel: "#14b8a6" })}
        locked={false}
        onRating={vi.fn()}
        onLabel={vi.fn()}
        onFlag={vi.fn()}
      />
    )
    expect(screen.getByRole("button", { name: "Custom color #14b8a6" })).toBeInTheDocument()
    expect(screen.getAllByRole("radio").filter(r => (r as HTMLInputElement).checked)).toHaveLength(0)
  })

  it("keeps showing the values but disables every field when the catalog is locked", () => {
    setup(true)
    expect(screen.getByRole("img", { name: "2 of 5 stars" })).toBeInTheDocument()
    expect(screen.getAllByRole("radio").every(r => (r as HTMLInputElement).disabled)).toBe(true)
    expect((screen.getByRole("button", { name: "Custom color" }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole("button", { name: "Rejected" }).hasAttribute("disabled")).toBe(true)
  })
})
