/** Sidebar > Smart collections: the list (filter, keyboard and drag reorder, context menu) and the new-collection dialog. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import type { SmartCollection } from "@/core/entities/project-db"

let confirmed = true
const confirmDialog = vi.fn(async (_opts: { title: string; destructive?: boolean }) => confirmed)
await mockModule("@/shared/components/ui", () => ({ confirmDialog }))

const { SmartCollectionsSection } = await import("../../../components/sidebar/SmartCollectionsSection")

const mine: SmartCollection = {
  id: "s1",
  name: "Sunsets",
  match: "all",
  rules: [{ field: "rating", op: "gte", value: 4 }]
}
const picks: SmartCollection = {
  id: "s2",
  name: "Picks",
  match: "all",
  rules: [{ field: "flag", op: "eq", value: "pick" }]
}
const third: SmartCollection = {
  id: "s3",
  name: "Street",
  match: "any",
  rules: [{ field: "iso", op: "gt", value: 800 }]
}

const order = () => useAppStore.getState().catalog.smartCollections.map(c => c.id)
const load = (...list: SmartCollection[]) =>
  act(() => useAppStore.setState(s => void (s.catalog.smartCollections = list)))
const row = (name: string) => screen.getByRole("button", { name })

/**
 * Renders the section.
 * @param active - The active smart collection id.
 * @returns The `onFilter` spy.
 */
const mount = (active: string | null = null) => {
  const onFilter = vi.fn()
  render(<SmartCollectionsSection activeSmartId={active} onFilter={onFilter} />)
  return onFilter
}

/** Picks an option of an open Base UI select: the item commits on a click that follows a pointer press. */
const choose = async (trigger: string, option: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: trigger }))
  const item = await screen.findByRole("option", { name: option })
  fireEvent.pointerDown(item)
  fireEvent.click(item)
}

beforeEach(() => {
  resetStore()
  confirmed = true
  confirmDialog.mockClear()
})
afterEach(cleanup)

describe("SmartCollectionsSection list", () => {
  it("says there are none yet", () => {
    mount()
    expect(screen.getByText("Smart collections")).toBeInTheDocument()
    expect(screen.getByText("No smart collections")).toBeInTheDocument()
  })

  it("lists collections, translates the built-in names and filters by the clicked one", () => {
    load({ id: "b", name: "Picks", match: "all", rules: [{ field: "flag", op: "eq", value: "pick" }] }, mine)
    const onFilter = mount("s1")
    expect(screen.queryByText("No smart collections")).toBeNull()
    expect(row("Picks")).toBeInTheDocument()
    expect(row("Sunsets").getAttribute("aria-current")).toBe("true")
    expect(row("Picks").getAttribute("aria-current")).toBeNull()
    fireEvent.click(row("Picks"))
    expect(onFilter).toHaveBeenCalledWith({ smartCollectionId: "b", collectionId: null })
  })

  it("reorders with Alt+arrows (Shift for the ends) and ignores other keys", () => {
    load(mine, picks, third)
    mount()
    fireEvent.keyDown(row("Sunsets"), { key: "ArrowDown", altKey: true })
    expect(order()).toEqual(["s2", "s1", "s3"])
    fireEvent.keyDown(row("Street"), { key: "ArrowUp", altKey: true, shiftKey: true })
    expect(order()).toEqual(["s3", "s2", "s1"])
    fireEvent.keyDown(row("Street"), { key: "ArrowDown", altKey: true, shiftKey: true })
    expect(order()).toEqual(["s2", "s1", "s3"])
    fireEvent.keyDown(row("Sunsets"), { key: "ArrowDown" }) // no Alt: nothing
    fireEvent.keyDown(row("Sunsets"), { key: "ArrowUp", altKey: true })
    expect(order()).toEqual(["s1", "s2", "s3"])
  })

  it("reorders by dragging one row onto another, dimming the dragged one meanwhile", () => {
    load(mine, picks, third)
    mount()
    const wrapper = (name: string) => row(name).parentElement!
    fireEvent.dragStart(wrapper("Sunsets"))
    expect(wrapper("Sunsets").className).toContain("opacity-40")
    expect(fireEvent.dragOver(wrapper("Sunsets"))).toBe(true) // over itself: not a drop target
    expect(fireEvent.dragOver(wrapper("Street"))).toBe(false) // preventDefault: a drop target
    fireEvent.drop(wrapper("Street"))
    expect(order()).toEqual(["s2", "s3", "s1"])
    expect(wrapper("Sunsets").className).not.toContain("opacity-40")
  })

  it("does nothing on a drop that did not start from a row, and clears the drag when it ends", () => {
    load(mine, picks)
    mount()
    const wrapper = (name: string) => row(name).parentElement!
    expect(fireEvent.dragOver(wrapper("Picks"))).toBe(true) // nothing dragged
    fireEvent.drop(wrapper("Picks"))
    expect(order()).toEqual(["s1", "s2"])
    fireEvent.dragStart(wrapper("Sunsets"))
    fireEvent.dragEnd(wrapper("Sunsets"))
    expect(wrapper("Sunsets").className).not.toContain("opacity-40")
    fireEvent.drop(wrapper("Picks")) // the drag was cancelled
    expect(order()).toEqual(["s1", "s2"])
  })

  describe("context menu", () => {
    const openMenu = async (name: string) => {
      fireEvent.contextMenu(row(name))
      await screen.findByRole("menuitem", { name: "Delete" })
    }

    it("moves a collection and disables the moves that would not change anything", async () => {
      load(mine, picks)
      mount()
      await openMenu("Sunsets")
      expect(screen.getByRole("menuitem", { name: "Move up" }).getAttribute("aria-disabled")).toBe("true")
      expect(screen.getByRole("menuitem", { name: "Move down" }).getAttribute("aria-disabled")).toBeNull()
      fireEvent.click(screen.getByRole("menuitem", { name: "Move down" }))
      expect(order()).toEqual(["s2", "s1"])
    })

    it("marks the last collection's downward moves as disabled", async () => {
      load(mine, picks)
      mount()
      await openMenu("Picks")
      expect(screen.getByRole("menuitem", { name: "Move to bottom" }).getAttribute("aria-disabled")).toBe("true")
    })

    it("deletes after confirming, naming the collection, and keeps it when declined", async () => {
      load(mine, picks)
      useAppStore.setState(s => void (s.catalog.filter.smartCollectionId = "s1"))
      mount()
      confirmed = false
      await openMenu("Sunsets")
      fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }))
      await act(async () => void (await Promise.resolve()))
      expect(order()).toEqual(["s1", "s2"])
      expect(confirmDialog.mock.calls[0]?.[0]).toMatchObject({
        title: "Delete smart collection “Sunsets”?",
        destructive: true
      })
      confirmed = true
      await openMenu("Sunsets")
      fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }))
      await act(async () => void (await Promise.resolve()))
      expect(order()).toEqual(["s2"])
      expect(useAppStore.getState().catalog.filter.smartCollectionId).toBeNull()
    })

    it("names a built-in collection by its translation when asking", async () => {
      load({ id: "b", name: "Picks", match: "all", rules: [{ field: "flag", op: "eq", value: "pick" }] })
      mount()
      await openMenu("Picks")
      fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }))
      expect(confirmDialog.mock.calls[0]?.[0].title).toBe("Delete smart collection “Picks”?")
    })
  })
})

describe("SmartCollectionsSection dialog", () => {
  const openDialog = async () => {
    fireEvent.click(screen.getByRole("button", { name: "New smart collection" }))
    return await screen.findByRole("dialog")
  }
  const created = () => useAppStore.getState().catalog.smartCollections

  it("opens with Create disabled until a name is typed, and Cancel closes it", async () => {
    mount()
    const dialog = await openDialog()
    const create = within(dialog).getByRole("button", { name: "Create" })
    expect(create.hasAttribute("disabled")).toBe(true)
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Smart collection name" }), {
      target: { value: "  " }
    })
    expect(create.hasAttribute("disabled")).toBe(true)
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Smart collection name" }), {
      target: { value: "Rated" }
    })
    expect(create.hasAttribute("disabled")).toBe(false)
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
    await act(async () => void (await new Promise(r => setTimeout(r, 0))))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(created()).toHaveLength(0)
  })

  it("creates a collection from a rule, coerces the number, closes and resets the form", async () => {
    mount()
    let dialog = await openDialog()
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Smart collection name" }), {
      target: { value: " Rated " }
    })
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Rule 1 value" }), { target: { value: "4" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }))
    expect(created()).toHaveLength(1)
    expect(created()[0]).toMatchObject({
      name: "Rated",
      match: "all",
      rules: [{ field: "rating", op: "gte", value: 4 }]
    })
    expect(screen.getByRole("button", { name: "Rated" })).toBeInTheDocument()
    await act(async () => void (await new Promise(r => setTimeout(r, 0))))
    expect(screen.queryByRole("dialog")).toBeNull()
    dialog = await openDialog() // a fresh form
    expect(
      (within(dialog).getByRole("textbox", { name: "Smart collection name" }) as HTMLInputElement).value
    ).toBe("")
    expect((within(dialog).getByRole("textbox", { name: "Rule 1 value" }) as HTMLInputElement).value).toBe("")
  })

  it("keeps the dialog open when no rule has a value", async () => {
    mount()
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Smart collection name" }), {
      target: { value: "Empty" }
    })
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }))
    expect(created()).toHaveLength(0)
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })

  it("takes a yes/no field without a value (as true), a match mode, an operator and up to three rules", async () => {
    mount()
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Smart collection name" }), {
      target: { value: "Mixed" }
    })
    await choose("Match mode", "Match any")
    await choose("Rule 1 field", "Is RAW")
    expect(within(dialog).getByRole("textbox", { name: "Rule 1 value" }).getAttribute("placeholder")).toBe(
      "true / false"
    )
    fireEvent.click(within(dialog).getByRole("button", { name: "Add rule" }))
    await choose("Rule 2 operator", "<")
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Rule 2 value" }), { target: { value: "3200" } })
    expect(within(dialog).getByRole("textbox", { name: "Rule 2 value" }).getAttribute("placeholder")).toBe("Value")
    await choose("Rule 2 field", "ISO")
    fireEvent.click(within(dialog).getByRole("button", { name: "Add rule" }))
    expect(within(dialog).queryByRole("button", { name: "Add rule" })).toBeNull() // three is the limit
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }))
    expect(created()[0]).toMatchObject({
      name: "Mixed",
      match: "any",
      rules: [
        { field: "isRaw", op: "gte", value: true },
        { field: "iso", op: "lt", value: 3200 }
      ]
    })
  })

  it("coerces an explicit false for a yes/no field", async () => {
    mount()
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Smart collection name" }), {
      target: { value: "Not edited" }
    })
    await choose("Rule 1 field", "Processed")
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Rule 1 value" }), { target: { value: "false" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }))
    expect(created()[0]?.rules[0]).toMatchObject({ field: "processed", value: false })
  })
})
