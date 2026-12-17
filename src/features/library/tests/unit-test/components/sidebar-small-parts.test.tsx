/** Library sidebar: focusOnMount, section header and row button, the Move menu items, the keyword tree, and the page. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@/shared/components/ui"

await mockModule("@/features/library/components/sidebar", () => ({
  CatalogSidebar: () => <aside data-testid="sidebar" />
}))
await mockModule("@/features/library/components", () => ({
  LibraryEdgeSwipe: () => <div data-testid="edge-swipe" />,
  LibraryMain: () => <main data-testid="main" />,
  LibrarySelectionBar: () => <div data-testid="selection-bar" />
}))
await mockModule("@/features/library/components/MetadataPanel", () => ({
  MetadataPanel: () => <section data-testid="metadata" />
}))

const { focusOnMount } = await import("../../../components/sidebar/helpers")
const { RowButton, SectionHeader } = await import("../../../components/sidebar/Parts")
const { MoveMenuItems } = await import("../../../components/sidebar/MoveMenuItems")
const { KeywordsSection } = await import("../../../components/sidebar/KeywordsSection")
const { LibraryPage } = await import("../../../pages/LibraryPage")

beforeEach(() => resetStore())
afterEach(cleanup)

describe("focusOnMount", () => {
  it("focuses the input it is given and tolerates null on unmount", () => {
    const input = document.createElement("input")
    document.body.append(input)
    focusOnMount(input)
    expect(document.activeElement === input).toBe(true)
    expect(() => focusOnMount(null)).not.toThrow()
    input.remove()
  })

  it("focuses an inline-edit input as it appears", () => {
    render(<input aria-label="rename" ref={focusOnMount} />)
    expect(document.activeElement?.getAttribute("aria-label")).toBe("rename")
  })
})

describe("SectionHeader and RowButton", () => {
  it("shows the title and its trailing action", () => {
    render(<SectionHeader title="Collections" action={<button type="button">add</button>} />)
    expect(screen.getByText("Collections")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "add" })).toBeInTheDocument()
  })

  it("marks the active row, shows a count only when given and forwards clicks and keys", () => {
    const onClick = vi.fn()
    const onKeyDown = vi.fn()
    const { rerender } = render(
      <RowButton active onClick={onClick} onKeyDown={onKeyDown} count={0}>
        Picks
      </RowButton>
    )
    const row = screen.getByRole("button", { name: /Picks/ })
    expect(row.getAttribute("aria-current")).toBe("true")
    expect(row.textContent).toBe("Picks0") // a count of zero is still shown
    fireEvent.click(row)
    fireEvent.keyDown(row, { key: "ArrowDown", altKey: true })
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onKeyDown.mock.calls[0]?.[0]).toMatchObject({ key: "ArrowDown", altKey: true })
    rerender(
      <RowButton active={false} onClick={onClick}>
        Picks
      </RowButton>
    )
    expect(screen.getByRole("button", { name: "Picks" }).getAttribute("aria-current")).toBeNull()
    expect(screen.getByRole("button", { name: "Picks" }).textContent).toBe("Picks")
  })
})

describe("MoveMenuItems", () => {
  const open = async (props: { isFirst?: boolean; isLast?: boolean }, onMove = vi.fn()) => {
    render(
      <ContextMenu>
        <ContextMenuTrigger render={<button type="button">row</button>} />
        <ContextMenuContent>
          <MoveMenuItems onMove={onMove} {...props} />
        </ContextMenuContent>
      </ContextMenu>
    )
    fireEvent.contextMenu(screen.getByText("row"))
    await screen.findByRole("menuitem", { name: "Move up" })
    return onMove
  }
  const disabled = () =>
    screen
      .getAllByRole("menuitem")
      .filter(i => i.getAttribute("aria-disabled") === "true")
      .map(i => i.textContent)

  it("offers the four moves in order and reports the chosen direction", async () => {
    const onMove = await open({})
    expect(screen.getAllByRole("menuitem").map(i => i.textContent)).toEqual([
      "Move up",
      "Move down",
      "Move to top",
      "Move to bottom"
    ])
    expect(disabled()).toEqual([])
    fireEvent.click(screen.getByRole("menuitem", { name: "Move to bottom" }))
    expect(onMove).toHaveBeenCalledWith("bottom")
  })

  it("cannot move the first item up or to the top", async () => {
    await open({ isFirst: true })
    expect(disabled()).toEqual(["Move up", "Move to top"])
  })

  it("cannot move the last item down or to the bottom", async () => {
    await open({ isLast: true })
    expect(disabled()).toEqual(["Move down", "Move to bottom"])
  })
})

describe("KeywordsSection", () => {
  const withKeywords = (lists: string[][]) =>
    act(() =>
      useAppStore.setState(s => {
        s.catalog.images = lists.map((keywords, i) => makeImageRecord(`k${i}`, { keywords }))
      })
    )

  it("says there are no keywords yet", () => {
    render(<KeywordsSection />)
    expect(screen.getByText("Keywords")).toBeInTheDocument()
    expect(screen.getByText("No keywords yet")).toBeInTheDocument()
  })

  it("lists top-level keywords with their photo counts and expands branches on demand", () => {
    withKeywords([["Travel/Italy/Rome"], ["Travel/France"], ["Pets"]])
    render(<KeywordsSection />)
    expect(screen.queryByText("No keywords yet")).toBeNull()
    expect(screen.getByTitle("Travel").textContent).toBe("Travel2")
    expect(screen.getByTitle("Pets").textContent).toBe("Pets1")
    expect(screen.queryByTitle("Travel/Italy")).toBeNull() // collapsed
    const expand = screen.getByRole("button", { name: "Expand keyword Travel" })
    expect(expand.getAttribute("aria-expanded")).toBe("false")
    fireEvent.click(expand)
    expect(screen.getByRole("button", { name: "Collapse keyword Travel" }).getAttribute("aria-expanded")).toBe(
      "true"
    )
    expect(screen.getByTitle("Travel/Italy")).toBeInTheDocument()
    expect(screen.getByTitle("Travel/France")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Expand keyword Italy" })) // nested level
    expect(screen.getByTitle("Travel/Italy/Rome").textContent).toBe("Rome1")
    fireEvent.click(screen.getByRole("button", { name: "Collapse keyword Travel" }))
    expect(screen.queryByTitle("Travel/Italy")).toBeNull()
  })

  it("filters the grid by the clicked keyword path and marks it current", () => {
    withKeywords([["Travel/Italy"], ["Pets"]])
    render(<KeywordsSection />)
    fireEvent.click(screen.getByTitle("Pets"))
    expect(useAppStore.getState().catalog.filter.search).toBe("Pets")
    expect(screen.getByTitle("Pets").getAttribute("aria-current")).toBe("true")
    expect(screen.getByTitle("Travel").getAttribute("aria-current")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Expand keyword Travel" }))
    fireEvent.click(screen.getByTitle("Travel/Italy"))
    expect(useAppStore.getState().catalog.filter.search).toBe("Travel/Italy")
  })
})

describe("LibraryPage", () => {
  it("puts the edge swipe first, then sidebar, grid and metadata side by side, and the selection bar last", () => {
    const { container } = render(<LibraryPage />)
    const ids = [...container.querySelectorAll("[data-testid]")].map(el => el.getAttribute("data-testid"))
    expect(ids).toEqual(["edge-swipe", "sidebar", "main", "metadata", "selection-bar"])
    const row = screen.getByTestId("sidebar").parentElement!
    expect([...row.children].map(c => c.getAttribute("data-testid"))).toEqual(["sidebar", "main", "metadata"])
    expect(row.className).toContain("flex")
  })
})
