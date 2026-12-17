/** The desktop selection pill and the phone's bottom action bar: copy/paste edit, remove after a confirmation, clear. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { ConfirmDialogHost } from "@/shared/components/ui/ConfirmDialog"
import { getActionHud } from "@/shared/components/ActionHud/services"
import { LibraryDesktopSelectionBar } from "../../../components/LibraryDesktopSelectionBar"
import { LibrarySelectionBar } from "../../../components/LibrarySelectionBar"
import { useLibraryUiStore } from "../../../stores"

const catalog = () => useAppStore.getState().catalog
const select = (...ids: string[]) => act(() => useAppStore.setState(s => void (s.catalog.selectedImageIds = ids)))
const markProcessed = (id: string) =>
  act(() =>
    useAppStore.setState(s => {
      const img = s.catalog.images.find(i => i.id === id)
      if (img) img.processed = true
    })
  )
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement

/** Clicks Remove and answers the confirmation dialog with `answer`; returns the dialog's title. */
async function removeAndAnswer(answer: "Remove" | "Cancel") {
  fireEvent.click(button("Remove"))
  const dialog = await screen.findByRole("dialog")
  const title = within(dialog).getByRole("heading").textContent
  fireEvent.click(within(dialog).getByRole("button", { name: answer }))
  await waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
  return title
}

beforeEach(() => {
  resetStore(["a", "b", "c"])
  useLibraryUiStore.getState().setSelectionMode(false)
})
afterEach(cleanup)

describe("LibraryDesktopSelectionBar", () => {
  it("renders nothing while no photo is selected", () => {
    const { container } = render(<LibraryDesktopSelectionBar />)
    expect(container.innerHTML).toBe("")
  })

  it("counts the selected photos and clears the selection with the cancel button", () => {
    select("a", "b")
    render(<LibraryDesktopSelectionBar />)
    expect(screen.getByText("2 selected")).toBeInTheDocument()
    fireEvent.click(button("Clear selection"))
    expect(catalog().selectedImageIds).toEqual([])
  })

  it("enables Copy edit only for one edited photo, copies it and says so", () => {
    select("a")
    const { unmount } = render(<LibraryDesktopSelectionBar />)
    expect(button("Copy edit").disabled).toBe(true) // a photo without edits has nothing to copy
    unmount()

    markProcessed("a")
    select("a", "b")
    const two = render(<LibraryDesktopSelectionBar />)
    expect(button("Copy edit").disabled).toBe(true) // more than one source
    two.unmount()

    select("a")
    render(<LibraryDesktopSelectionBar />)
    expect(button("Copy edit").disabled).toBe(false)
    fireEvent.click(button("Copy edit"))
    expect(catalog().copiedEditSettings).not.toBeNull()
    expect(getActionHud()?.message).toBe("Edit copied")
  })

  it("asks by name before removing one photo, then removes it and clears the selection", async () => {
    select("b")
    render(
      <>
        <ConfirmDialogHost />
        <LibraryDesktopSelectionBar />
      </>
    )
    expect(await removeAndAnswer("Remove")).toBe("Remove “b.jpg” from the catalog?")
    expect(catalog().images.map(i => i.id)).toEqual(["a", "c"])
    expect(catalog().selectedImageIds).toEqual([])
  })

  it("asks with the count for several photos, and keeps them when cancelled", async () => {
    select("a", "c")
    render(
      <>
        <ConfirmDialogHost />
        <LibraryDesktopSelectionBar />
      </>
    )
    expect(await removeAndAnswer("Cancel")).toBe("Remove 2 photos from the catalog?")
    expect(catalog().images).toHaveLength(3)
    expect(catalog().selectedImageIds).toEqual(["a", "c"])
  })
})

describe("LibrarySelectionBar (phone)", () => {
  it("renders nothing outside selection mode", () => {
    select("a")
    const { container } = render(<LibrarySelectionBar />)
    expect(container.innerHTML).toBe("")
  })

  it("disables every action when nothing is selected", () => {
    useLibraryUiStore.getState().setSelectionMode(true)
    render(<LibrarySelectionBar />)
    expect(["Remove", "Copy edit", "Paste edit"].map(n => button(n).disabled)).toEqual([true, true, true])
  })

  it("copies one edited photo's settings and then pastes them onto the selection", () => {
    useLibraryUiStore.getState().setSelectionMode(true)
    markProcessed("a")
    select("a")
    render(<LibrarySelectionBar />)
    expect(button("Paste edit").disabled).toBe(true) // clipboard is empty
    fireEvent.click(button("Copy edit"))
    expect(catalog().copiedEditSettings).not.toBeNull()
    expect(getActionHud()?.message).toBe("Edit copied")

    select("b", "c")
    expect(button("Copy edit").disabled).toBe(true)
    expect(button("Paste edit").disabled).toBe(false)
    fireEvent.click(button("Paste edit"))
    expect(getActionHud()?.message).toBe("Edit pasted, 2 photos")
    expect(
      catalog()
        .images.filter(i => i.processed)
        .map(i => i.id)
    ).toEqual(["a", "b", "c"])
  })

  it("removes the selection after a confirmation and leaves selection mode", async () => {
    useLibraryUiStore.getState().setSelectionMode(true)
    select("a", "b")
    render(
      <>
        <ConfirmDialogHost />
        <LibrarySelectionBar />
      </>
    )
    expect(await removeAndAnswer("Remove")).toBe("Remove 2 photos from the catalog?")
    expect(catalog().images.map(i => i.id)).toEqual(["c"])
    expect(catalog().selectedImageIds).toEqual([])
    expect(useLibraryUiStore.getState().selectionMode).toBe(false)
  })

  it("keeps the photos and selection mode when the confirmation is cancelled", async () => {
    useLibraryUiStore.getState().setSelectionMode(true)
    select("c")
    render(
      <>
        <ConfirmDialogHost />
        <LibrarySelectionBar />
      </>
    )
    expect(await removeAndAnswer("Cancel")).toBe("Remove “c.jpg” from the catalog?")
    expect(catalog().images).toHaveLength(3)
    expect(useLibraryUiStore.getState().selectionMode).toBe(true)
  })
})
