/** The metadata panel's Keywords block: chips, typing and suggestions, and the reusable keyword sets. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { ConfirmDialogHost } from "@/shared/components/ui/ConfirmDialog"
import { KeywordsSection } from "../../../components/MetadataPanel/KeywordsSection"

const catalog = () => useAppStore.getState().catalog
const keywordsOf = (id: string) => catalog().images.find(i => i.id === id)!.keywords

/** The Keywords block for photo `id`, re-read from the store like the panel does. */
function Live({ id }: Readonly<{ id: string }>) {
  const image = useAppStore(s => s.catalog.images.find(i => i.id === id))
  return image ? <KeywordsSection image={image} /> : null
}
const mount = (id = "a") =>
  render(
    <>
      <ConfirmDialogHost />
      <Live id={id} />
    </>
  )
const input = () => screen.getByRole("textbox", { name: "Add keywords" }) as HTMLInputElement
const type = (text: string) => fireEvent.change(input(), { target: { value: text } })
const press = (key: string) => fireEvent.keyDown(input(), { key })
const tag = (...keywords: string[]) => act(() => catalog().addKeywords(["a"], keywords))
const button = (name: string) => screen.getByRole("button", { name })

beforeEach(() => resetStore(["a", "b"]))
afterEach(cleanup)

describe("KeywordsSection — assigned keywords", () => {
  it("lists nothing while the photo has no keywords", () => {
    mount()
    expect(screen.queryByRole("list", { name: "Keywords" }) === null).toBe(true)
  })

  it("shows each keyword by its last path segment and removes one from this photo only", () => {
    act(() => catalog().addKeywords(["a", "b"], ["Travel/Bali"]))
    tag("Food")
    mount()
    const list = screen.getByRole("list", { name: "Keywords" })
    expect(within(list).getByText("Bali").closest("li")?.getAttribute("title")).toBe("Travel/Bali")
    fireEvent.click(button("Remove keyword Travel/Bali"))
    expect(keywordsOf("a")).toEqual(["Food"])
    expect(keywordsOf("b")).toEqual(["Travel/Bali"])
  })
})

describe("KeywordsSection — adding", () => {
  it("adds comma-separated keywords, normalising their paths, on Enter and clears the box", () => {
    mount()
    type(" Travel / Bali , Food ,, ")
    press("Enter")
    expect(keywordsOf("a")).toEqual(["Travel/Bali", "Food"])
    expect(input().value).toBe("")
  })

  it("keeps what was typed when it holds no keyword, and ignores other keys", () => {
    mount()
    type(" , ")
    press("Enter")
    expect(input().value).toBe(" , ")
    type("Sky")
    press("a")
    expect(keywordsOf("a")).toEqual([])
  })

  it("tags the whole selection when there is one", () => {
    act(() => catalog().selectAll(["a", "b"]))
    mount()
    type("Sunset")
    press("Enter")
    expect(keywordsOf("a")).toEqual(["Sunset"])
    expect(keywordsOf("b")).toEqual(["Sunset"])
  })

  it("suggests catalog keywords that match, minus the ones the photo already has", () => {
    act(() => catalog().addKeywords(["b"], ["Travel/Bali", "Travel/Bangkok", "Food"]))
    tag("Travel/Bali")
    mount()
    expect(screen.queryByRole("list", { name: "Keyword suggestions" }) === null).toBe(true)
    type("ba")
    const list = screen.getByRole("list", { name: "Keyword suggestions" })
    expect(
      within(list)
        .getAllByRole("button")
        .map(b => b.textContent)
    ).toEqual(["Travel/Bangkok"])
    fireEvent.click(within(list).getByRole("button", { name: "Travel/Bangkok" }))
    expect(keywordsOf("a")).toEqual(["Travel/Bali", "Travel/Bangkok"])
    expect(input().value).toBe("")
  })
})

describe("KeywordsSection — keyword sets", () => {
  const saveButton = () => button("Save current keywords as a set") as HTMLButtonElement

  it("explains sets while there are none, and cannot save a photo without keywords", () => {
    mount()
    expect(screen.getByText(/save them as a reusable set/)).toBeInTheDocument()
    expect(saveButton().disabled).toBe(true)
  })

  it("saves the photo's keywords as a named set, proposing 'Set 1', and makes it the active one", async () => {
    tag("Sky", "Travel/Bali")
    mount()
    fireEvent.click(saveButton())
    const dialog = await screen.findByRole("dialog")
    const name = within(dialog).getByLabelText("Name this keyword set:") as HTMLInputElement
    expect(name.value).toBe("Set 1")
    fireEvent.change(name, { target: { value: "Holiday" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "OK" }))
    await waitFor(() => expect(catalog().keywordSets.length).toBe(1))
    expect(catalog().keywordSets[0]).toMatchObject({ name: "Holiday", keywords: ["Sky", "Travel/Bali"] })
    expect(screen.getByRole("button", { name: "Holiday" })).toBeInTheDocument()
    expect(screen.getByLabelText("Keywords in Holiday")).toBeInTheDocument()
  })

  it("saves nothing when the name prompt is cancelled", async () => {
    tag("Sky")
    mount()
    fireEvent.click(saveButton())
    const dialog = await screen.findByRole("dialog")
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
    expect(catalog().keywordSets).toEqual([])
  })

  describe("with saved sets", () => {
    beforeEach(() => {
      catalog().createKeywordSet("Trip", ["Travel/Bali", "Sky"])
      catalog().createKeywordSet("Food", ["Dinner"])
    })

    it("shows the first set by default and switches with its chip", () => {
      mount()
      expect(screen.getByLabelText("Keywords in Trip")).toBeInTheDocument()
      fireEvent.click(button("Food"))
      expect(screen.getByLabelText("Keywords in Food")).toBeInTheDocument()
      expect(screen.queryByLabelText("Keywords in Trip") === null).toBe(true)
    })

    it("applies one keyword of the set, or all of them, to the photo", () => {
      mount()
      fireEvent.click(button("Bali"))
      expect(keywordsOf("a")).toEqual(["Travel/Bali"])
      fireEvent.click(button("Apply all"))
      expect(keywordsOf("a")).toEqual(["Travel/Bali", "Sky"])
      expect(keywordsOf("b")).toEqual([])
    })

    it("applies a set to the selection when there is one", () => {
      act(() => catalog().selectAll(["a", "b"]))
      mount()
      fireEvent.click(button("Apply all"))
      expect(keywordsOf("b")).toEqual(["Travel/Bali", "Sky"])
    })

    it("deletes the active set after a confirmation, and keeps it when declined", async () => {
      mount()
      fireEvent.click(button("Delete keyword set Trip"))
      let dialog = await screen.findByRole("dialog")
      expect(within(dialog).getByRole("heading").textContent).toBe("Delete keyword set “Trip”?")
      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
      await waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
      expect(catalog().keywordSets.length).toBe(2)

      fireEvent.click(button("Delete keyword set Trip"))
      dialog = await screen.findByRole("dialog")
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }))
      await waitFor(() => expect(catalog().keywordSets.map(s => s.name)).toEqual(["Food"]))
    })
  })
})
