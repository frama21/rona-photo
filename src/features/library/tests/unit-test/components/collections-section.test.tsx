/** The sidebar's COLLECTIONS list: create, rename, reorder (menu, keyboard, drag), add the selection, delete. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { ConfirmDialogHost } from "@/shared/components/ui/ConfirmDialog"
import { CollectionsSection } from "../../../components/sidebar/CollectionsSection"

const catalog = () => useAppStore.getState().catalog
const names = () => catalog().collections.map(c => c.name)
const onFilter = vi.fn<(u: { collectionId: string | null; smartCollectionId: null }) => void>()

const mount = (active: string | null = null) =>
  render(
    <>
      <ConfirmDialogHost />
      <CollectionsSection activeCollectionId={active} onFilter={onFilter} />
    </>
  )
/** The row's button (named after the collection, with its photo count). */
const row = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) })
const openMenu = async (name: string) => {
  fireEvent.contextMenu(row(name))
  await screen.findByRole("menu")
}
const choose = (name: string | RegExp) => fireEvent.click(screen.getByRole("menuitem", { name }))
const add = (...list: string[]) => act(() => void list.forEach(n => catalog().createCollection(n)))

beforeEach(() => {
  resetStore(["a", "b", "c"])
  onFilter.mockClear()
})
afterEach(cleanup)

describe("CollectionsSection — listing", () => {
  it("says there are none yet, and lists them with their photo counts once there are", () => {
    const { unmount } = mount()
    expect(screen.getByText("No collections yet")).toBeInTheDocument()
    unmount()
    add("Trips", "Food")
    const id = catalog().collections[0].id
    act(() => catalog().addToCollection(["a", "b"], id))
    mount()
    expect(screen.queryByText("No collections yet") === null).toBe(true)
    expect(row("Trips").textContent).toBe("Trips2")
    expect(row("Food").textContent).toBe("Food0")
  })

  it("filters by the clicked collection and marks the active one", () => {
    add("Trips", "Food")
    const food = catalog().collections[1].id
    mount(food)
    expect(row("Food").getAttribute("aria-current")).toBe("true")
    expect(row("Trips").getAttribute("aria-current")).toBeNull()
    fireEvent.click(row("Trips"))
    expect(onFilter).toHaveBeenCalledWith({ collectionId: catalog().collections[0].id, smartCollectionId: null })
  })
})

describe("CollectionsSection — creating", () => {
  const nameBox = () => screen.getByRole("textbox", { name: "New collection name" }) as HTMLInputElement

  it("adds a collection named in the inline box and shows its photos", () => {
    mount()
    fireEvent.click(screen.getByRole("button", { name: "New collection" }))
    expect(document.activeElement).toBe(nameBox())
    fireEvent.change(nameBox(), { target: { value: "  Trips  " } })
    fireEvent.keyDown(nameBox(), { key: "Enter" })
    expect(names()).toEqual(["Trips"])
    expect(catalog().filter.collectionId).toBe(catalog().collections[0].id)
    expect(screen.queryByRole("textbox") === null).toBe(true)
  })

  it("commits when the box loses focus, and creates nothing from an empty name", () => {
    mount()
    fireEvent.click(screen.getByRole("button", { name: "New collection" }))
    fireEvent.change(nameBox(), { target: { value: "Blurred" } })
    fireEvent.blur(nameBox())
    expect(names()).toEqual(["Blurred"])
    fireEvent.click(screen.getByRole("button", { name: "New collection" }))
    fireEvent.change(nameBox(), { target: { value: "   " } })
    fireEvent.keyDown(nameBox(), { key: "Enter" })
    expect(names()).toEqual(["Blurred"])
  })

  it("Escape closes the box without creating anything", () => {
    mount()
    fireEvent.click(screen.getByRole("button", { name: "New collection" }))
    fireEvent.change(nameBox(), { target: { value: "Nope" } })
    fireEvent.keyDown(nameBox(), { key: "Escape" })
    expect(screen.queryByRole("textbox") === null).toBe(true)
    expect(names()).toEqual([])
  })
})

describe("CollectionsSection — row menu", () => {
  it("renames through the menu, replacing the row with a box holding its name", async () => {
    add("Trips", "Food")
    mount()
    await openMenu("Trips")
    choose("Rename")
    const box = (await screen.findByRole("textbox", { name: "Rename collection" })) as HTMLInputElement
    expect(box.value).toBe("Trips")
    fireEvent.change(box, { target: { value: "  Journeys " } })
    fireEvent.keyDown(box, { key: "Enter" })
    expect(names()).toEqual(["Journeys", "Food"])
    expect(screen.queryByRole("textbox") === null).toBe(true)
  })

  it("keeps the old name when the rename is emptied, escaped or lost to a blur with no change", async () => {
    add("Trips")
    mount()
    for (const finish of ["empty", "escape"] as const) {
      await openMenu("Trips")
      choose("Rename")
      const box = await screen.findByRole("textbox", { name: "Rename collection" })
      if (finish === "empty") {
        fireEvent.change(box, { target: { value: " " } })
        fireEvent.blur(box)
      } else {
        fireEvent.change(box, { target: { value: "Changed" } })
        fireEvent.keyDown(box, { key: "Escape" })
      }
      await waitFor(() => expect(screen.queryByRole("textbox") === null).toBe(true))
      expect(names()).toEqual(["Trips"])
    }
  })

  it("moves a collection with the menu items, disabling the ones that cannot apply", async () => {
    add("A", "B", "C")
    mount()
    await openMenu("A")
    expect(screen.getByRole("menuitem", { name: "Move up" }).getAttribute("aria-disabled")).toBe("true")
    expect(screen.getByRole("menuitem", { name: "Move to top" }).getAttribute("aria-disabled")).toBe("true")
    choose("Move to bottom")
    expect(names()).toEqual(["B", "C", "A"])
  })

  it("offers no 'Add selected' item while nothing is selected", async () => {
    add("Trips")
    mount()
    await openMenu("Trips")
    expect(screen.queryByRole("menuitem", { name: /Add .* selected/ }) === null).toBe(true)
  })

  it("adds the selected photos with 'Add n selected'", async () => {
    add("Trips")
    act(() => catalog().selectAll(["a", "c"]))
    mount()
    await openMenu("Trips")
    choose("Add 2 selected")
    expect(catalog().collections[0].imageIds).toEqual(["a", "c"])
  })

  it("deletes a collection after a confirmation, and keeps it when declined", async () => {
    add("Trips")
    mount()
    await openMenu("Trips")
    choose("Delete")
    let dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByRole("heading").textContent).toBe("Delete collection “Trips”?")
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
    expect(names()).toEqual(["Trips"])

    await waitFor(() => expect(screen.queryByRole("menu") === null).toBe(true))
    await openMenu("Trips")
    choose("Delete")
    dialog = await screen.findByRole("dialog")
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }))
    await waitFor(() => expect(names()).toEqual([]))
  })
})

describe("CollectionsSection — reordering", () => {
  it("moves a collection with Alt+arrow keys on its row, and ignores plain arrows", () => {
    add("A", "B", "C")
    mount()
    fireEvent.keyDown(row("B"), { key: "ArrowDown" })
    expect(names()).toEqual(["A", "B", "C"])
    fireEvent.keyDown(row("B"), { key: "ArrowUp", altKey: true })
    expect(names()).toEqual(["B", "A", "C"])
    fireEvent.keyDown(row("B"), { key: "ArrowDown", altKey: true, shiftKey: true })
    expect(names()).toEqual(["A", "C", "B"])
  })

  it("reorders by dragging one row onto another, and ignores a drop of nothing", () => {
    add("A", "B", "C")
    mount()
    const wrap = (n: string) => row(n).parentElement as HTMLElement
    fireEvent.drop(wrap("A")) // nothing is being dragged
    expect(names()).toEqual(["A", "B", "C"])
    fireEvent.dragStart(wrap("C"))
    expect(wrap("C").className).toContain("opacity-40")
    const over = new Event("dragover", { bubbles: true, cancelable: true })
    wrap("A").dispatchEvent(over)
    expect(over.defaultPrevented).toBe(true) // A accepts a drop
    const self = new Event("dragover", { bubbles: true, cancelable: true })
    wrap("C").dispatchEvent(self)
    expect(self.defaultPrevented).toBe(false) // but not its own row
    fireEvent.drop(wrap("A"))
    expect(names()).toEqual(["C", "A", "B"])
    expect(wrap("C").className).not.toContain("opacity-40")
  })

  it("forgets the drag when it ends without a drop, and refuses drops meanwhile", () => {
    add("A", "B")
    mount()
    const wrap = (n: string) => row(n).parentElement as HTMLElement
    fireEvent.dragStart(wrap("B"))
    fireEvent.dragEnd(wrap("B"))
    const over = new Event("dragover", { bubbles: true, cancelable: true })
    wrap("A").dispatchEvent(over)
    expect(over.defaultPrevented).toBe(false)
  })
})
