/** One grid cell: thumbnail or placeholder, selection cues, click/keyboard/context-menu actions, drag reorder, long press. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { makeImageRecord } from "@/test/factories"
import type { ImageRecord } from "@/core/entities/image-record"

const urls = new Map<string, string>()
await mockModule("@/shared/services/catalog", async real => ({
  ...real,
  useThumbnail: (image: { id: string }, variant: string) => urls.get(`${image.id}:${variant}`) ?? null
}))
const nameSharedElement = vi.fn<(el: Element, name: string) => void>()
await mockModule("@/shared/services", async real => ({ ...real, nameSharedElement }))

import { useAppStore } from "@/app/stores"
import { GridItem } from "../../../components/grid/GridItem"
import type { GridItemProps } from "../../../components/grid/types"
import { useLibraryUiStore } from "../../../stores"
import { getDraggedPhoto, setDraggedPhoto } from "../../../services"

const catalog = () => useAppStore.getState().catalog

const cellOf = (image: ImageRecord, over: Partial<GridItemProps> = {}) => (
  <GridItem
    image={image}
    visibleIds={["a", "b", "c", "d"]}
    thumbSize="medium"
    colIndex={2}
    tabbable={false}
    onFocusCell={() => {}}
    isDesktop
    {...over}
  />
)
const cell = () => screen.getByRole("gridcell")

beforeEach(() => {
  resetStore(["a", "b", "c", "d"])
  useLibraryUiStore.getState().setSelectionMode(false)
  nameSharedElement.mockReset()
  setDraggedPhoto(null)
})
afterEach(() => {
  cleanup()
  urls.clear()
  vi.useRealTimers()
})

const image = (id = "a", over: Partial<ImageRecord> = {}) =>
  catalog().images.find(i => i.id === id) ?? makeImageRecord(id, over)
const withImage = (id: string, over: Partial<ImageRecord>) => {
  act(() =>
    useAppStore.setState(s => ({
      catalog: { ...s.catalog, images: s.catalog.images.map(i => (i.id === id ? { ...i, ...over } : i)) }
    }))
  )
  return image(id)
}

describe("GridItem cell semantics", () => {
  it("is a described grid cell in the roving tab order only when tabbable", () => {
    const onFocusCell = vi.fn()
    const picked = withImage("a", { rating: 3, flag: "pick" })
    const { rerender } = render(cellOf(picked, { onFocusCell, tabbable: true }))
    expect(cell().getAttribute("aria-label")).toBe("a.jpg, 3 stars, picked")
    expect(cell().getAttribute("aria-colindex")).toBe("2")
    expect(cell().getAttribute("data-image-id")).toBe("a")
    expect(cell().tabIndex).toBe(0)
    fireEvent.focus(cell())
    expect(onFocusCell).toHaveBeenCalledWith("a")
    rerender(cellOf(picked, { tabbable: false }))
    expect(cell().tabIndex).toBe(-1)
  })

  it("reflects selection with aria-selected and a mark (desktop) or a check disc (phone)", () => {
    act(() => catalog().selectImage("a"))
    const { container, rerender } = render(cellOf(image("a")))
    expect(cell().getAttribute("aria-selected")).toBe("true")
    expect(container.querySelector("span.bg-accent.rounded-full:not(.flex)")).not.toBeNull()
    expect(container.querySelector("svg.lucide-check")).toBeNull()
    rerender(cellOf(image("a"), { isDesktop: false }))
    expect(container.querySelector("svg.lucide-check")).not.toBeNull()
    rerender(cellOf(image("b")))
    expect(cell().getAttribute("aria-selected")).toBe("false")
  })

  it("dims a rejected photo", () => {
    render(cellOf(withImage("a", { flag: "reject" })))
    expect(cell().className).toContain("opacity-60")
  })
})

describe("GridItem thumbnail", () => {
  it("shows a skeleton until the preview is ready", () => {
    const { container } = render(cellOf(image("a")))
    expect(screen.queryByRole("img")).toBeNull()
    expect(container.querySelector(".animate-shimmer")).not.toBeNull()
  })

  it("shows at once when decoded, fades in on load, and uses the variant of the grid size", () => {
    urls.set("a:sm", "blob:small")
    urls.set("a:md", "blob:medium")
    urls.set("a:lg", "blob:large")
    const { rerender } = render(cellOf(image("a"), { thumbSize: "small" }))
    const img = () => screen.getByRole("img", { name: "a.jpg" })
    expect(img().getAttribute("src")).toBe("blob:small")
    // a photo that is already decoded when it mounts shows at once (the fake DOM reports every image as complete)
    expect(img().hasAttribute("data-loaded")).toBe(true)
    img().removeAttribute("data-loaded")
    fireEvent.load(img())
    expect(img().hasAttribute("data-loaded")).toBe(true)
    rerender(cellOf(image("a"), { thumbSize: "large" }))
    expect(img().getAttribute("src")).toBe("blob:large")
    rerender(cellOf(image("a"), { thumbSize: "medium" }))
    expect(img().getAttribute("src")).toBe("blob:medium")
  })

  it("marks an image that fails to load as settled", () => {
    urls.set("a:md", "blob:broken")
    render(cellOf(image("a")))
    const img = screen.getByRole("img", { name: "a.jpg" })
    img.removeAttribute("data-loaded")
    fireEvent.error(img)
    expect(img.hasAttribute("data-loaded")).toBe(true)
  })

  it("keeps a photo whose original went missing dimmed, with a warning chip", () => {
    urls.set("a:md", "blob:x")
    const { container } = render(cellOf(withImage("a", { missing: true })))
    expect(screen.getByRole("img", { name: "a.jpg" }).className).toContain("data-loaded:opacity-45")
    expect(container.querySelector("[title]")?.getAttribute("title")).toBeTruthy()
    expect(cell().getAttribute("aria-label")).toContain("original file not found")
  })

  it("shows the file type and reason for a photo that cannot be previewed", () => {
    urls.set("a:md", "blob:never-used")
    render(cellOf(withImage("a", { unsupported: true, fileName: "shot.heic", decodeError: "no decoder" })))
    expect(screen.queryByRole("img", { name: "shot.heic" })).toBeNull()
    expect(screen.getByText("HEIC")).toBeInTheDocument()
    expect(screen.getByText("Preview unavailable").parentElement!.getAttribute("title")).toBe("no decoder")
  })

  it("names the file type with a question mark when it has no extension", () => {
    render(cellOf(withImage("a", { unsupported: true, fileName: "README" })))
    expect(screen.getByText("?")).toBeInTheDocument()
  })

  it("shows the enhanced badge on desktop and a RAW tag on phones", () => {
    const raw = withImage("a", { isRaw: true, enhanced: { type: "denoise" } as never })
    const { rerender } = render(cellOf(raw))
    expect(screen.getByRole("img", { name: "Enhanced: AI Denoise" })).toBeInTheDocument()
    expect(screen.queryByText("RAW")).toBeNull()
    rerender(cellOf(raw, { isDesktop: false }))
    expect(screen.queryByRole("img", { name: /Enhanced/ })).toBeNull()
    expect(screen.getByText("RAW")).toBeInTheDocument()
  })
})

describe("GridItem click and keyboard", () => {
  it("selects on a plain click, extends with Shift and toggles with Ctrl or Meta", () => {
    render(cellOf(image("c")))
    fireEvent.click(cell())
    expect(catalog().selectedImageIds).toEqual(["c"])
    fireEvent.click(cell(), { ctrlKey: true })
    expect(catalog().selectedImageIds).toEqual([])
    fireEvent.click(cell(), { metaKey: true })
    expect(catalog().selectedImageIds).toEqual(["c"])
    act(() => catalog().selectImage("a"))
    fireEvent.click(cell(), { shiftKey: true })
    expect(catalog().selectedImageIds).toEqual(["a", "b", "c"])
  })

  it("toggles instead of selecting while selection mode is on", () => {
    act(() => useLibraryUiStore.getState().setSelectionMode(true))
    render(cellOf(image("b")))
    fireEvent.click(cell())
    expect(catalog().selectedImageIds).toEqual(["b"])
    fireEvent.click(cell())
    expect(catalog().selectedImageIds).toEqual([])
  })

  it("opens the photo in Develop on a phone tap, morphing the thumbnail", () => {
    urls.set("b:md", "blob:b")
    render(cellOf(image("b"), { isDesktop: false }))
    fireEvent.click(cell())
    expect(useAppStore.getState().ui.view).toBe("develop")
    expect(catalog().activeImageId).toBe("b")
    expect(nameSharedElement).toHaveBeenCalledWith(screen.getByRole("img", { name: "b.jpg" }), "photo")
  })

  it("opens in Develop on double click, without a morph when there is no thumbnail yet", () => {
    render(cellOf(image("b")))
    fireEvent.doubleClick(cell())
    expect(useAppStore.getState().ui.view).toBe("develop")
    expect(catalog().activeImageId).toBe("b")
    expect(nameSharedElement).not.toHaveBeenCalled()
  })

  it("Space toggles the selection and Enter selects", () => {
    render(cellOf(image("b")))
    fireEvent.keyDown(cell(), { key: " " })
    expect(catalog().selectedImageIds).toEqual(["b"])
    fireEvent.keyDown(cell(), { key: " " })
    expect(catalog().selectedImageIds).toEqual([])
    fireEvent.keyDown(cell(), { key: "Enter" })
    expect(catalog().selectedImageIds).toEqual(["b"])
  })
})

describe("GridItem context menu", () => {
  it("right-click selects a photo outside the selection first, and opens the menu", async () => {
    act(() => catalog().selectImage("a"))
    render(cellOf(image("b")))
    fireEvent.contextMenu(cell())
    expect(catalog().selectedImageIds).toEqual(["b"])
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit in Develop" }))
    expect(useAppStore.getState().ui.view).toBe("develop")
    expect(catalog().activeImageId).toBe("b")
  })

  it("right-click inside a multi-selection keeps it", async () => {
    act(() => {
      catalog().selectImage("a")
      catalog().toggleSelection("b")
    })
    render(cellOf(image("b")))
    fireEvent.contextMenu(cell())
    await screen.findByRole("menuitem", { name: "Edit in Develop" })
    expect(catalog().selectedImageIds).toEqual(["a", "b"])
  })

  it("does not select or open a menu on a phone", async () => {
    render(cellOf(image("b"), { isDesktop: false }))
    fireEvent.contextMenu(cell())
    await act(async () => {})
    expect(catalog().selectedImageIds).toEqual([])
    expect(screen.queryByRole("menuitem")).toBeNull()
  })

  it("Enhancement applies to the whole selection when this photo is part of it", async () => {
    withImage("a", { isRaw: true })
    withImage("b", { isRaw: true })
    act(() => {
      catalog().selectImage("a")
      catalog().toggleSelection("b")
    })
    render(cellOf(image("b")))
    fireEvent.contextMenu(cell())
    fireEvent.click(await screen.findByRole("menuitem", { name: "Enhancement (2)" }))
    expect(useAppStore.getState().ui.enhanceDialogOpen).toBe(true)
    expect(useAppStore.getState().ui.enhanceTargetIds).toEqual(["a", "b"])
  })

  it("Enhancement applies to this photo alone when it is not selected", async () => {
    withImage("c", { isRaw: true })
    act(() => catalog().selectImage("a"))
    render(cellOf(image("c")))
    fireEvent.contextMenu(cell()) // the right-click selects it first
    fireEvent.click(await screen.findByRole("menuitem", { name: "Enhancement" }))
    expect(useAppStore.getState().ui.enhanceTargetIds).toEqual(["c"])
  })
})

describe("GridItem reorder inside a collection", () => {
  let collectionId: string
  beforeEach(() => {
    act(() => {
      collectionId = catalog().createCollection("Trip")
      catalog().addToCollection(["a", "b", "c"], collectionId)
    })
  })
  const order = () => catalog().collections.find(c => c.id === collectionId)!.imageIds

  it("is draggable only in a collection, and shows the grab cursor", () => {
    const { rerender } = render(cellOf(image("a")))
    expect(cell().getAttribute("draggable")).toBe("false")
    expect(cell().className).toContain("cursor-pointer")
    rerender(cellOf(image("a"), { reorderCollectionId: collectionId }))
    expect(cell().getAttribute("draggable")).toBe("true")
    expect(cell().className).toContain("cursor-grab")
  })

  it("dims the dragged cell and clears the drag when it ends", () => {
    render(cellOf(image("a"), { reorderCollectionId: collectionId }))
    fireEvent.dragStart(cell())
    expect(getDraggedPhoto()).toBe("a")
    expect(cell().className).toContain("opacity-40")
    fireEvent.dragEnd(cell())
    expect(getDraggedPhoto()).toBeNull()
    expect(cell().className).not.toContain("opacity-40")
  })

  it("drops another photo onto this one to reorder", () => {
    render(cellOf(image("c"), { reorderCollectionId: collectionId }))
    setDraggedPhoto("a")
    expect(fireEvent.dragOver(cell())).toBe(false) // default prevented: a valid drop target
    fireEvent.drop(cell())
    expect(order()).toEqual(["b", "c", "a"])
    expect(getDraggedPhoto()).toBeNull()
  })

  it("is not a drop target for itself or when nothing is dragged", () => {
    render(cellOf(image("c"), { reorderCollectionId: collectionId }))
    expect(fireEvent.dragOver(cell())).toBe(true)
    setDraggedPhoto("c")
    expect(fireEvent.dragOver(cell())).toBe(true)
    fireEvent.drop(cell())
    expect(order()).toEqual(["a", "b", "c"])
  })

  it("the context menu orders the photo within the collection", async () => {
    render(cellOf(image("a"), { reorderCollectionId: collectionId }))
    fireEvent.contextMenu(cell())
    fireEvent.click(await screen.findByRole("menuitem", { name: "Order in collection" }))
    fireEvent.click(await screen.findByRole("menuitem", { name: "Move down" }))
    expect(order()).toEqual(["b", "a", "c"])
  })

  it("Alt+Arrow moves the photo within the collection", () => {
    render(cellOf(image("c"), { reorderCollectionId: collectionId }))
    fireEvent.keyDown(cell(), { key: "ArrowUp", altKey: true })
    expect(order()).toEqual(["a", "c", "b"])
  })
})

describe("GridItem long press on a phone", () => {
  const press = () => {
    vi.useFakeTimers()
    render(cellOf(image("b"), { isDesktop: false }))
    fireEvent.pointerDown(cell(), { pointerId: 1, clientX: 5, clientY: 5 })
  }

  it("a long press starts multi-select with this photo", () => {
    press()
    act(() => void vi.advanceTimersByTime(600))
    expect(catalog().selectedImageIds).toEqual(["b"])
    expect(useLibraryUiStore.getState().selectionMode).toBe(true)
  })

  it("lifting before the delay does not", () => {
    press()
    act(() => void vi.advanceTimersByTime(200))
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 5, clientY: 5 })
    act(() => void vi.advanceTimersByTime(600))
    expect(useLibraryUiStore.getState().selectionMode).toBe(false)
  })

  it("is not armed on desktop", () => {
    vi.useFakeTimers()
    render(cellOf(image("b")))
    fireEvent.pointerDown(cell(), { pointerId: 1, clientX: 5, clientY: 5 })
    act(() => void vi.advanceTimersByTime(600))
    expect(useLibraryUiStore.getState().selectionMode).toBe(false)
  })
})
