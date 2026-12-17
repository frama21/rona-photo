/** The grid cell's helpers: click and key rules, drag-to-reorder handlers, the thumbnail variant and the extension badge. */
import type React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { useLibraryUiStore } from "../../../stores"
import { getDraggedPhoto, setDraggedPhoto } from "../../../services"
import {
  fileExtension,
  handleCellClick,
  handleCellKeyDown,
  reorderDragHandlers,
  thumbVariant
} from "../../../components/grid/helpers"

const catalog = () => useAppStore.getState().catalog
const click = (mods: Partial<React.MouseEvent> = {}) => mods as React.MouseEvent
const keyEvent = (key: string, mods: Partial<React.KeyboardEvent> = {}) => {
  const preventDefault = vi.fn()
  const stopPropagation = vi.fn()
  const e = { key, altKey: false, shiftKey: false, preventDefault, stopPropagation, ...mods }
  return Object.assign(e as unknown as React.KeyboardEvent, { preventDefault, stopPropagation })
}

beforeEach(() => {
  resetStore(["a", "b", "c", "d"])
  useLibraryUiStore.getState().setSelectionMode(false)
  setDraggedPhoto(null)
})
afterEach(() => setDraggedPhoto(null))

describe("thumbVariant / fileExtension", () => {
  it("maps the grid size to the thumbnail variant", () => {
    expect([thumbVariant("small"), thumbVariant("medium"), thumbVariant("large")]).toEqual(["sm", "md", "lg"])
  })

  it("shows the file extension in capitals, or ? when there is none", () => {
    expect(fileExtension("IMG_0001.cr3")).toBe("CR3")
    expect(fileExtension("archive.tar.gz")).toBe("GZ")
    expect(fileExtension("noextension")).toBe("?")
  })
})

describe("handleCellClick", () => {
  const ids = ["a", "b", "c", "d"]

  it("selects a range with Shift", () => {
    catalog().selectImage("a")
    const open = vi.fn()
    handleCellClick(click({ shiftKey: true }), "c", ids, true, open)
    expect(catalog().selectedImageIds).toEqual(["a", "b", "c"])
    expect(open).not.toHaveBeenCalled()
  })

  it("toggles with Ctrl or Cmd", () => {
    handleCellClick(click({ ctrlKey: true }), "b", ids, true, vi.fn())
    handleCellClick(click({ metaKey: true }), "c", ids, true, vi.fn())
    expect(catalog().selectedImageIds).toEqual(["b", "c"])
    handleCellClick(click({ ctrlKey: true }), "b", ids, true, vi.fn())
    expect(catalog().selectedImageIds).toEqual(["c"])
  })

  it("toggles in selection mode instead of opening, even on a phone", () => {
    useLibraryUiStore.getState().setSelectionMode(true)
    const open = vi.fn()
    handleCellClick(click(), "b", ids, false, open)
    expect(catalog().selectedImageIds).toEqual(["b"])
    expect(open).not.toHaveBeenCalled()
  })

  it("opens the photo in Develop on a phone", () => {
    const open = vi.fn()
    handleCellClick(click(), "b", ids, false, open)
    expect(open).toHaveBeenCalledTimes(1)
    expect(catalog().selectedImageIds).toEqual([])
  })

  it("selects only that photo on desktop", () => {
    catalog().selectImage("a")
    const open = vi.fn()
    handleCellClick(click(), "d", ids, true, open)
    expect(catalog().selectedImageIds).toEqual(["d"])
    expect(catalog().activeImageId).toBe("d")
    expect(open).not.toHaveBeenCalled()
  })
})

describe("handleCellKeyDown", () => {
  beforeEach(() => {
    catalog().createCollection("Trip")
    const id = catalog().collections[0].id
    catalog().addToCollection(["a", "b", "c"], id)
  })
  const collectionId = () => catalog().collections[0].id

  it("moves the photo inside the collection with Alt+arrow and swallows the key", () => {
    const e = keyEvent("ArrowDown", { altKey: true })
    handleCellKeyDown(e, "a", collectionId())
    expect(catalog().collections[0].imageIds).toEqual(["b", "a", "c"])
    expect(e.preventDefault).toHaveBeenCalled()
    expect(e.stopPropagation).toHaveBeenCalled()
  })

  it("ignores Alt+arrow when no collection is being reordered", () => {
    const e = keyEvent("ArrowDown", { altKey: true })
    handleCellKeyDown(e, "a", null)
    expect(catalog().collections[0].imageIds).toEqual(["a", "b", "c"])
    expect(e.stopPropagation).not.toHaveBeenCalled()
  })

  it("toggles the selection with Space", () => {
    const e = keyEvent(" ")
    handleCellKeyDown(e, "b", undefined)
    expect(catalog().selectedImageIds).toEqual(["b"])
    expect(e.preventDefault).toHaveBeenCalled()
    handleCellKeyDown(keyEvent(" "), "b", undefined)
    expect(catalog().selectedImageIds).toEqual([])
  })

  it("selects the photo with Enter, and does nothing for other keys", () => {
    handleCellKeyDown(keyEvent("x"), "c", undefined)
    expect(catalog().selectedImageIds).toEqual([])
    handleCellKeyDown(keyEvent("Enter"), "c", undefined)
    expect(catalog().selectedImageIds).toEqual(["c"])
  })
})

describe("reorderDragHandlers", () => {
  const dragEvent = () => ({ preventDefault: vi.fn() }) as unknown as React.DragEvent<HTMLElement>

  it("gives no handlers when the grid is not reorderable", () => {
    expect(reorderDragHandlers(null, "a", vi.fn())).toEqual({})
    expect(reorderDragHandlers(undefined, "a", vi.fn())).toEqual({})
  })

  it("marks the photo as dragged on start and clears it on end", () => {
    const setDragging = vi.fn<(d: boolean) => void>()
    const h = reorderDragHandlers("col", "a", setDragging)
    h.onDragStart?.(dragEvent())
    expect(getDraggedPhoto()).toBe("a")
    expect(setDragging).toHaveBeenLastCalledWith(true)
    h.onDragEnd?.(dragEvent())
    expect(getDraggedPhoto()).toBeNull()
    expect(setDragging).toHaveBeenLastCalledWith(false)
  })

  it("accepts a drop only from another photo", () => {
    const h = reorderDragHandlers("col", "b", vi.fn())
    const idle = dragEvent()
    h.onDragOver?.(idle)
    expect(idle.preventDefault).not.toHaveBeenCalled()
    setDraggedPhoto("b")
    const self = dragEvent()
    h.onDragOver?.(self)
    expect(self.preventDefault).not.toHaveBeenCalled()
    setDraggedPhoto("a")
    const other = dragEvent()
    h.onDragOver?.(other)
    expect(other.preventDefault).toHaveBeenCalled()
  })

  it("reorders the collection when another photo is dropped on this one", () => {
    catalog().createCollection("Trip")
    const id = catalog().collections[0].id
    catalog().addToCollection(["a", "b", "c"], id)
    setDraggedPhoto("c")
    const e = dragEvent()
    reorderDragHandlers(id, "a", vi.fn()).onDrop?.(e)
    expect(e.preventDefault).toHaveBeenCalled()
    expect(catalog().collections[0].imageIds).toEqual(["c", "a", "b"])
    expect(getDraggedPhoto()).toBeNull()
  })

  it("leaves the order alone for a drop on itself or with nothing dragged", () => {
    catalog().createCollection("Trip")
    const id = catalog().collections[0].id
    catalog().addToCollection(["a", "b"], id)
    const h = reorderDragHandlers(id, "a", vi.fn())
    h.onDrop?.(dragEvent())
    setDraggedPhoto("a")
    h.onDrop?.(dragEvent())
    expect(catalog().collections[0].imageIds).toEqual(["a", "b"])
    expect(getDraggedPhoto()).toBeNull()
  })
})
