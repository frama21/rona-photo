/** Compare view: side by side with eliminate-until-one-winner, and the overlay mode for exactly two photos. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"

const toast = vi.fn<(options: { type: string; title: string }) => void>()
await mockModule("@/shared/components/ui", async real => ({ ...real, toast }))
const urls = new Map<string, string>()
await mockModule("@/shared/services/catalog", async real => ({
  ...real,
  useThumbnail: (image: { id: string }, variant: string) => urls.get(`${image.id}:${variant}`) ?? null
}))

import { useAppStore } from "@/app/stores"
import { CompareView } from "../../../components/compare/CompareView"
import { GRID_LAYOUT } from "../../../components/compare/constants"

const catalog = () => useAppStore.getState().catalog
const select = (...ids: string[]) =>
  act(() => {
    catalog().clearSelection()
    for (const id of ids) catalog().toggleSelection(id)
  })

beforeEach(() => {
  resetStore(["a", "b", "c", "d", "e"])
  act(() => catalog().setView("compare"))
  toast.mockReset()
  urls.clear()
})
afterEach(() => {
  cleanup()
})

describe("CompareView winner and empty resolution", () => {
  it("renders nothing and returns to the grid when no photo is selected", () => {
    const { container } = render(<CompareView />)
    expect(container.firstChild).toBeNull()
    expect(catalog().view).toBe("grid")
    expect(toast).not.toHaveBeenCalled()
  })

  it("declares the one remaining photo the winner: toast, selected, back to the grid", () => {
    select("b")
    const { container } = render(<CompareView />)
    expect(container.firstChild).toBeNull()
    expect(toast).toHaveBeenCalledWith({ type: "success", title: "Winner: b.jpg" })
    expect(catalog().selectedImageIds).toEqual(["b"])
    expect(catalog().view).toBe("grid")
  })

  it("does not declare a winner when the view is not compare", () => {
    act(() => catalog().setView("grid"))
    select("b")
    render(<CompareView />)
    expect(toast).not.toHaveBeenCalled()
  })

  it("skips selected ids that are not in the catalog", () => {
    act(() => useAppStore.setState(s => ({ catalog: { ...s.catalog, selectedImageIds: ["a", "ghost", "b"] } })))
    render(<CompareView />)
    expect(screen.queryAllByRole("img")).toHaveLength(0) // no previews yet
    expect(screen.getByRole("button", { name: "Eliminate a.jpg" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Eliminate b.jpg" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /ghost/ })).toBeNull()
  })
})

describe("CompareView side by side", () => {
  it("shows each selected photo with its name, preview and rating", () => {
    urls.set("a:lg", "blob:a-lg")
    urls.set("b:md", "blob:b-md") // medium stands in while the large one is not ready
    select("a", "b")
    render(<CompareView />)
    expect(screen.getByText("Compare — eliminate photos until one winner remains")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "a.jpg" }).getAttribute("src")).toBe("blob:a-lg")
    expect(screen.getByRole("img", { name: "b.jpg" }).getAttribute("src")).toBe("blob:b-md")
    expect(screen.getAllByRole("group", { name: "Set rating" })).toHaveLength(2)
  })

  it("lays out two, three and four photos, and never shows more than four", () => {
    select("a", "b")
    const { container, rerender } = render(<CompareView />)
    const gridOf = () => container.querySelector<HTMLElement>(".grid")!
    expect(gridOf().className).toContain(GRID_LAYOUT[2])
    select("a", "b", "c")
    rerender(<CompareView />)
    expect(gridOf().className).toContain("grid-cols-3")
    select("a", "b", "c", "d")
    rerender(<CompareView />)
    expect(gridOf().className).toContain("grid-cols-2 grid-rows-2")
    select("a", "b", "c", "d", "e")
    rerender(<CompareView />)
    expect(screen.getAllByRole("button", { name: /^Eliminate / })).toHaveLength(4)
    expect(screen.queryByRole("button", { name: "Eliminate e.jpg" })).toBeNull()
  })

  it("eliminating a photo drops it from the selection; the last one standing wins", () => {
    select("a", "b", "c")
    render(<CompareView />)
    fireEvent.click(screen.getByRole("button", { name: "Eliminate b.jpg" }))
    expect(catalog().selectedImageIds).toEqual(["a", "c"])
    expect(screen.queryByRole("button", { name: "Eliminate b.jpg" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Eliminate a.jpg" }))
    expect(toast).toHaveBeenCalledWith({ type: "success", title: "Winner: c.jpg" })
    expect(catalog().view).toBe("grid")
  })

  it("clicking a photo makes it the active one (the metadata panel follows)", () => {
    select("a", "b")
    render(<CompareView />)
    fireEvent.click(screen.getByText("b.jpg"))
    expect(catalog().activeImageId).toBe("b")
    const cell = screen.getByText("b.jpg").closest<HTMLElement>("div.relative.flex")!
    expect(cell.className).toContain("ring-accent-strong")
  })

  it("rates a photo from its stars", () => {
    select("a", "b")
    render(<CompareView />)
    fireEvent.click(screen.getAllByRole("button", { name: "Rate 4 stars" })[0]!)
    expect(catalog().images.find(i => i.id === "a")!.rating).toBe(4)
  })

  it("explains a photo that cannot be decoded, with the reason on hover", () => {
    act(() =>
      useAppStore.setState(s => ({
        catalog: {
          ...s.catalog,
          images: s.catalog.images.map(i =>
            i.id === "a" ? { ...i, unsupported: true, decodeError: "bad header" } : i
          )
        }
      }))
    )
    select("a", "b")
    render(<CompareView />)
    expect(screen.getByText("Preview unavailable").parentElement!.getAttribute("title")).toBe("bad header")
  })

  it("Back to grid returns to the library grid", () => {
    select("a", "b")
    render(<CompareView />)
    fireEvent.click(screen.getByRole("button", { name: "Back to grid" }))
    expect(catalog().view).toBe("grid")
  })
})

describe("CompareView overlay mode", () => {
  const overlayToggle = () => screen.getByRole("button", { name: "Overlay mode" })

  it("is offered only for exactly two photos", () => {
    select("a", "b", "c")
    render(<CompareView />)
    expect((overlayToggle() as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole("button", { name: "Side by side mode" }).getAttribute("aria-pressed")).toBe("true")
  })

  it("stacks the two photos, with its own hint, and goes back to side by side", () => {
    select("a", "b")
    render(<CompareView />)
    fireEvent.click(overlayToggle())
    expect(screen.getByText("Compare — overlay two photos to spot differences")).toBeInTheDocument()
    expect(screen.getByText("Base: a.jpg")).toBeInTheDocument()
    expect(screen.getByText("Top: b.jpg")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Eliminate / })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Side by side mode" }))
    expect(screen.getAllByRole("button", { name: /^Eliminate / })).toHaveLength(2)
  })

  it("falls back to side by side when the selection grows past two", () => {
    select("a", "b")
    render(<CompareView />)
    fireEvent.click(overlayToggle())
    expect(screen.getByText("Base: a.jpg")).toBeInTheDocument()
    select("a", "b", "c")
    expect(screen.queryByText("Base: a.jpg")).toBeNull()
    expect(screen.getAllByRole("button", { name: /^Eliminate / })).toHaveLength(3)
  })
})
