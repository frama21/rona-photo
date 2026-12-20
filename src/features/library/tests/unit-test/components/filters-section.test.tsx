/** The sidebar's FILTERS block (rating, labels, flags, file type, hide rejected, reset). */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { FiltersSection } from "../../../components/sidebar/FiltersSection"

const catalog = () => useAppStore.getState().catalog
const filter = () => catalog().filter
const reset = () => screen.queryByRole("button", { name: "Reset filters" })

beforeEach(() => {
  resetStore(["a", "b", "c"])
})
afterEach(cleanup)

describe("FiltersSection", () => {
  it("starts with nothing to reset", () => {
    render(<FiltersSection />)
    expect(reset()).toBeNull()
    expect(screen.getByRole("switch", { name: "Hide rejected" }).getAttribute("aria-checked")).toBe("false")
  })

  it("sets the minimum rating from the stars, and a second click on the same star clears it", () => {
    render(<FiltersSection />)
    fireEvent.click(screen.getByRole("button", { name: "Rate 3 stars" }))
    expect(filter().minRating).toBe(3)
    fireEvent.click(screen.getByRole("button", { name: "Rate 3 stars" }))
    expect(filter().minRating).toBe(0)
  })

  it("toggles colour labels on and off, showing which are pressed", () => {
    render(<FiltersSection />)
    const red = () => screen.getByRole("button", { name: "Filter Red label" })
    fireEvent.click(red())
    fireEvent.click(screen.getByRole("button", { name: "Filter Blue label" }))
    expect(filter().labels).toEqual(["red", "blue"])
    expect(red().getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(red())
    expect(filter().labels).toEqual(["blue"])
    expect(red().getAttribute("aria-pressed")).toBe("false")
  })

  it("has a chip for custom colours that filters every hex label as one", () => {
    render(<FiltersSection />)
    const custom = () => screen.getByRole("button", { name: "Filter custom color labels" })
    expect(custom().getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(custom())
    expect(filter().labels).toEqual(["custom"])
    expect(custom().getAttribute("aria-pressed")).toBe("true")
    expect(reset()).not.toBeNull()
    fireEvent.click(custom())
    expect(filter().labels).toEqual([])
  })

  it("offers every flag as a toggle and allows several at once", () => {
    render(<FiltersSection />)
    const flags = screen.getAllByRole("button", { name: /^(Picked|Unflagged|Rejected)$/ })
    expect(flags.map(b => b.textContent)).toEqual(["Picked", "Unflagged", "Rejected"])
    fireEvent.click(screen.getByRole("button", { name: "Picked" }))
    fireEvent.click(screen.getByRole("button", { name: "Rejected" }))
    expect([...filter().flags].sort()).toEqual(["pick", "reject"])
    fireEvent.click(screen.getByRole("button", { name: "Picked" }))
    expect(filter().flags).toEqual(["reject"])
  })

  it("filters by file type through the select", async () => {
    render(<FiltersSection />)
    const trigger = screen.getByRole("combobox", { name: "File type filter" })
    expect(trigger.textContent).toContain("All")
    await act(async () => void fireEvent.click(trigger))
    const option = await screen.findByRole("option", { name: "RAW" })
    fireEvent.pointerDown(option) // the item commits on a click that follows a pointer press
    fireEvent.click(option)
    expect(filter().fileType).toBe("raw")
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "File type filter" }).textContent).toContain("RAW")
    )
  })

  it("hides rejected photos with the switch", () => {
    render(<FiltersSection />)
    fireEvent.click(screen.getByRole("switch", { name: "Hide rejected" }))
    expect(filter().hideRejected).toBe(true)
  })

  it("shows Reset filters once any of its filters is set, and puts them all back", () => {
    render(<FiltersSection />)
    act(() => catalog().setFilter({ minRating: 2, labels: ["red"], hideRejected: true }))
    fireEvent.click(reset()!)
    expect(filter()).toMatchObject({ minRating: 0, labels: [], flags: [], fileType: "all", hideRejected: false })
    expect(reset()).toBeNull()
  })

  it("does not count the search text or a collection as a sidebar filter", () => {
    render(<FiltersSection />)
    act(() => catalog().setFilter({ search: "dune" }))
    expect(reset()).toBeNull()
  })
})
