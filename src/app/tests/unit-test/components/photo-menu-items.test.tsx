/** The shared right-click menu body of a photo (Library grid and Develop viewer): every entry and what it does. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { currentDialog, settleDialog } from "@/shared/components/ui/services"
import { ContextMenu, ContextMenuTrigger } from "@/shared/components/ui"

const removeWithUndo = vi.fn()
const confirmDeleteFromDisk = vi.fn(async (..._args: unknown[]) => undefined)
const toastBatchWithUndo = vi.fn()
await mockModule("@/shared/services/catalog", () => ({
  removeWithUndo,
  confirmDeleteFromDisk,
  toastBatchWithUndo
}))

const { PhotoMenuItems } = await import("@/shared/components/photo-menu")
const { LABEL_MENU } = await import("@/shared/components/photo-menu/constants")

const catalog = () => useAppStore.getState().catalog
const image = () => makeImageRecord("a", { fileName: "a.jpg" })

/** Opens the menu on a fake photo; the props decide which optional entries it shows. */
function openMenu(props: Partial<Parameters<typeof PhotoMenuItems>[0]> = {}) {
  render(
    <ContextMenu>
      <ContextMenuTrigger render={<div>photo</div>} />
      <PhotoMenuItems image={image()} targetIds={() => catalog().selectedImageIds} {...props} />
    </ContextMenu>
  )
  fireEvent.contextMenu(screen.getByText("photo"))
}

/** Opens a submenu by its trigger (keyboard: the same path a keyboard user takes). */
async function openSub(name: string) {
  const trigger = await screen.findByRole("menuitem", { name })
  fireEvent.keyDown(trigger, { key: "ArrowRight" })
  return trigger
}

beforeEach(() => {
  resetStore(["a", "b"])
  catalog().selectImage("a")
  removeWithUndo.mockClear()
  confirmDeleteFromDisk.mockClear()
  toastBatchWithUndo.mockClear()
})
afterEach(() => {
  cleanup()
  if (currentDialog()) settleDialog(false)
})

describe("PhotoMenuItems", () => {
  it("offers the common entries only, without the Library and Develop extras", async () => {
    openMenu()
    await screen.findByRole("menuitem", { name: "Rating" })
    const names = screen.getAllByRole("menuitem").map(i => i.textContent)
    expect(names).toEqual([
      "Rating",
      "Color label",
      "Flag",
      "Add to collection",
      "Remove from catalog",
      "Delete from disk…"
    ])
  })

  it("shows Edit in Develop and Order in collection only when asked, and they call back", async () => {
    const onEditInDevelop = vi.fn()
    const onMove = vi.fn()
    openMenu({ onEditInDevelop, onMove })
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit in Develop" }))
    expect(onEditInDevelop).toHaveBeenCalledTimes(1)
    cleanup()
    openMenu({ onMove })
    await openSub("Order in collection")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Move to bottom" }))
    expect(onMove).toHaveBeenCalledWith("bottom")
  })

  it("sets a rating on the target photos from the Rating submenu", async () => {
    openMenu()
    await openSub("Rating")
    fireEvent.click(await screen.findByRole("menuitem", { name: "★★★☆☆" }))
    expect(catalog().images.find(i => i.id === "a")?.rating).toBe(3)
    expect(catalog().images.find(i => i.id === "b")?.rating).toBe(0)
  })

  it("clears a rating with No rating", async () => {
    catalog().setRating(["a"], 4)
    openMenu()
    await openSub("Rating")
    fireEvent.click(await screen.findByRole("menuitem", { name: "No rating" }))
    expect(catalog().images.find(i => i.id === "a")?.rating).toBe(0)
  })

  it("lists every colour label and sets the chosen one", async () => {
    openMenu()
    await openSub("Color label")
    await screen.findByRole("menuitem", { name: /Red/ })
    const texts = screen.getAllByRole("menuitem").map(i => i.textContent)
    for (const l of ["None", "Red", "Yellow", "Green", "Blue", "Purple"]) expect(texts).toContain(l)
    expect(LABEL_MENU).toHaveLength(6)
    fireEvent.click(screen.getByRole("menuitem", { name: /Red/ }))
    expect(catalog().images.find(i => i.id === "a")?.colorLabel).toBe("red")
  })

  it("flags the target photos as picked, rejected or unflagged", async () => {
    openMenu()
    await openSub("Flag")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Reject" }))
    expect(catalog().images.find(i => i.id === "a")?.flag).toBe("reject")
    cleanup()
    openMenu()
    await openSub("Flag")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Pick" }))
    expect(catalog().images.find(i => i.id === "a")?.flag).toBe("pick")
    cleanup()
    openMenu()
    await openSub("Flag")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Unflagged" }))
    expect(catalog().images.find(i => i.id === "a")?.flag).toBe("none")
  })

  it("says there are no collections, or adds the photos to the chosen one", async () => {
    openMenu()
    await openSub("Add to collection")
    const none = await screen.findByRole("menuitem", { name: "No collections" })
    expect(none.getAttribute("aria-disabled")).toBe("true")
    cleanup()
    const id = catalog().createCollection("Trip")
    openMenu()
    await openSub("Add to collection")
    fireEvent.click(await screen.findByRole("menuitem", { name: "Trip" }))
    expect(catalog().collections.find(c => c.id === id)?.imageIds).toEqual(["a"])
  })

  it("only offers Sync settings with several photos selected and an active one", async () => {
    openMenu()
    await screen.findByRole("menuitem", { name: "Rating" })
    expect(screen.queryByRole("menuitem", { name: "Sync settings from active" })).toBeNull()
    cleanup()
    act(() => {
      catalog().selectImage("a")
      useAppStore.setState(s => {
        s.catalog.selectedImageIds = ["a", "b"]
      })
    })
    openMenu({ targetIds: () => ["a", "b"] })
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sync settings from active" }))
    expect(toastBatchWithUndo).toHaveBeenCalledWith("Synced 1 photo from a.jpg")
  })

  it("does not sync when the active photo is gone", async () => {
    act(() => {
      useAppStore.setState(s => {
        s.catalog.activeImageId = "ghost"
        s.catalog.selectedImageIds = ["a", "b"]
      })
    })
    openMenu({ targetIds: () => ["a", "b"] })
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sync settings from active" }))
    expect(toastBatchWithUndo).not.toHaveBeenCalled()
  })

  it("removes after the user confirms, naming the photo, and does nothing when declined", async () => {
    openMenu({ targetIds: () => ["a"] })
    fireEvent.click(await screen.findByRole("menuitem", { name: "Remove from catalog" }))
    await waitFor(() => expect(currentDialog()?.title).toBe("Remove “a.jpg” from the catalog?"))
    act(() => settleDialog(false))
    await act(async () => {})
    expect(removeWithUndo).not.toHaveBeenCalled()
    cleanup()
    openMenu({ targetIds: () => ["a", "b"] })
    fireEvent.click(await screen.findByRole("menuitem", { name: "Remove from catalog" }))
    await waitFor(() => expect(currentDialog()?.title).toBe("Remove 2 photos from the catalog?"))
    act(() => settleDialog(true))
    await waitFor(() => expect(removeWithUndo).toHaveBeenCalledWith(["a", "b"]))
  })

  it("hands Delete from disk to its own confirmation with the subject's name", async () => {
    openMenu({ targetIds: () => ["a"] })
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete from disk…" }))
    expect(confirmDeleteFromDisk).toHaveBeenCalledWith(["a"], "“a.jpg”")
    cleanup()
    openMenu({ targetIds: () => ["a", "b"] })
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete from disk…" }))
    expect(confirmDeleteFromDisk).toHaveBeenLastCalledWith(["a", "b"], "2 photos")
  })

  describe("Enhancement", () => {
    it("is disabled and marked RAW only when no target is a RAW photo", async () => {
      const onEnhance = vi.fn()
      openMenu({ onEnhance })
      const item = await screen.findByRole("menuitem", { name: /Enhancement/ })
      expect(item.getAttribute("aria-disabled")).toBe("true")
      expect(item.textContent).toContain("RAW only")
      fireEvent.click(item)
      expect(onEnhance).not.toHaveBeenCalled()
    })

    it("counts only the RAW photos among several targets, and runs", async () => {
      act(() => {
        useAppStore.setState(s => {
          for (const i of s.catalog.images) i.isRaw = true
        })
      })
      const onEnhance = vi.fn()
      openMenu({ onEnhance, targetIds: () => ["a", "b"] })
      const item = await screen.findByRole("menuitem", { name: "Enhancement (2)" })
      fireEvent.click(item)
      expect(onEnhance).toHaveBeenCalledTimes(1)
    })

    it("uses the plain name for a single RAW photo", async () => {
      act(() => {
        useAppStore.setState(s => {
          s.catalog.images[0].isRaw = true
        })
      })
      openMenu({ onEnhance: vi.fn(), targetIds: () => ["a", "b"] })
      expect(await screen.findByRole("menuitem", { name: "Enhancement" })).toBeInTheDocument()
    })
  })
})
