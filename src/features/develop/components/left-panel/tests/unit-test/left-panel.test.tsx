/** The Develop left panel: Navigator, the collections switcher and the Info / History / Sets / Snapshots tabs. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { defaultSmartCollections } from "@/core/entities/project-db"

const thumbs = new Map<string, string>()
await mockModule("@/shared/services/catalog", real => ({
  ...real,
  useThumbnail: (image: { id: string }) => thumbs.get(image.id) ?? null,
  renderSettingsPreview: async () => null
}))

const { CollectionsList } = await import("../../components/CollectionsList")
const { NavigatorMini } = await import("../../components/NavigatorMini")
const { DevelopLeftPanel } = await import("../../components/DevelopLeftPanel")
const { useEditorStore } = await import("../../../../stores")

const ed = () => useEditorStore.getState()
const filter = () => useAppStore.getState().catalog.filter
const isActive = (name: string) => screen.getByRole("button", { name }).className.includes("bg-selection/20")

beforeEach(() => {
  thumbs.clear()
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
})
afterEach(cleanup)

describe("CollectionsList", () => {
  const seed = () =>
    useAppStore.setState(s => {
      let n = 0
      s.catalog.collections = [
        { id: "c1", name: "Wedding", imageIds: ["a"], createdAt: "2026-01-01T00:00:00.000Z" },
        { id: "c2", name: "Travel", imageIds: [], createdAt: "2026-01-01T00:00:00.000Z" }
      ]
      s.catalog.smartCollections = [
        ...defaultSmartCollections(() => `sc${n++}`).slice(0, 1),
        { id: "mine", name: "My rule", match: "all", rules: [] }
      ]
    })

  it("offers only All photos, selected, when there are no collections", () => {
    render(<CollectionsList />)
    expect(screen.getAllByRole("button")).toHaveLength(1)
    expect(isActive("All photos")).toBe(true)
    expect(screen.queryByText("Collections")).toBeNull()
    expect(screen.queryByText("Smart collections")).toBeNull()
  })

  it("groups collections and smart collections, naming built-in smart ones in the active language", () => {
    seed()
    render(<CollectionsList />)
    expect(screen.getAllByRole("button").map(b => b.textContent)).toEqual([
      "All photos",
      "Wedding",
      "Travel",
      "Picks",
      "My rule"
    ])
    expect(screen.getByText("Collections")).toBeTruthy()
    expect(screen.getByText("Smart collections")).toBeTruthy()
  })

  it("filters to a collection, then to a smart collection, then back to everything", () => {
    seed()
    render(<CollectionsList />)
    fireEvent.click(screen.getByRole("button", { name: "Wedding" }))
    expect([filter().collectionId, filter().smartCollectionId]).toEqual(["c1", null])
    expect(isActive("Wedding")).toBe(true)
    expect(isActive("All photos")).toBe(false)

    fireEvent.click(screen.getByRole("button", { name: "My rule" }))
    expect([filter().collectionId, filter().smartCollectionId]).toEqual([null, "mine"])
    expect(isActive("My rule")).toBe(true)
    expect(isActive("Wedding")).toBe(false)

    fireEvent.click(screen.getByRole("button", { name: "All photos" }))
    expect([filter().collectionId, filter().smartCollectionId]).toEqual([null, null])
    expect(isActive("All photos")).toBe(true)
  })
})

describe("NavigatorMini", () => {
  const box = () => screen.getByRole("img", { name: "Photo navigator" })

  it("says no image is open when Develop has none", () => {
    render(<NavigatorMini />)
    expect(screen.getByText("No image open.")).toBeTruthy()
    expect(screen.queryByRole("img")).toBeNull()
  })

  it("fits a landscape photo to the box width and shows Fit with no view region", () => {
    ed().openInEditor("a")
    render(<NavigatorMini />)
    expect([box().style.width, box().style.height]).toEqual(["216px", "144px"])
    expect(screen.getByText("Fit")).toBeTruthy()
    expect(box().querySelector("[aria-hidden='true']")).toBeNull()
  })

  it("caps the height for a portrait photo, and assumes 3:2 when the size is unknown", () => {
    useAppStore.setState(s => void (s.catalog.images[0].dimensions = { width: 4000, height: 6000 }))
    ed().openInEditor("a")
    const { unmount } = render(<NavigatorMini />)
    expect([box().style.width, box().style.height]).toEqual(["100px", "150px"])
    unmount()
    useAppStore.setState(s => void (s.catalog.images[0].dimensions = { width: 0, height: 0 }))
    render(<NavigatorMini />)
    expect([box().style.width, box().style.height]).toEqual(["216px", "144px"])
  })

  it("shows the thumbnail when ready and a shimmer before", () => {
    ed().openInEditor("a")
    const { unmount } = render(<NavigatorMini />)
    expect(box().querySelector("img")).toBeNull()
    expect(box().querySelector(".animate-shimmer")).toBeTruthy()
    unmount()
    thumbs.set("a", "blob:thumb")
    render(<NavigatorMini />)
    expect(box().querySelector("img")?.getAttribute("src")).toBe("blob:thumb")
  })

  it("outlines the visible region and the zoom percentage once zoomed in", () => {
    ed().openInEditor("a")
    render(<NavigatorMini />)
    act(() => {
      useEditorStore.setState({ zoom: 2, viewport: { cx: 0.5, cy: 0.5, w: 0.5, h: 0.4 } })
    })
    expect(screen.getByText("200%")).toBeTruthy()
    const region = box().querySelector<HTMLElement>("[aria-hidden='true']")!
    expect([region.style.left, region.style.top, region.style.width, region.style.height]).toEqual([
      "25%",
      "30%",
      "50%",
      "40%"
    ])
  })
})

describe("DevelopLeftPanel", () => {
  it("shows the Navigator and the Info tab first, with a note when no photo is open", () => {
    render(<DevelopLeftPanel />)
    expect(screen.getByText("Navigator")).toBeTruthy()
    expect(screen.getByRole("tab", { name: "Info" }).getAttribute("aria-selected")).toBe("true")
    expect(screen.getByText("No photo open.")).toBeTruthy()
    expect(screen.getByText("No image open.")).toBeTruthy()
  })

  it("lists the open photo's details on the Info tab", () => {
    ed().openInEditor("a")
    render(<DevelopLeftPanel />)
    expect(screen.getByText("Name")).toBeTruthy()
    expect(screen.getAllByText("a.jpg").length).toBeGreaterThan(0)
    expect(screen.getByRole("img", { name: "Photo navigator" })).toBeTruthy()
  })

  it("switches between History, Sets and Snapshots", () => {
    ed().openInEditor("a")
    render(<DevelopLeftPanel />)
    fireEvent.click(screen.getByRole("tab", { name: "History" }))
    expect(screen.getByText("Import")).toBeTruthy()
    expect(screen.queryByText("New snapshot")).toBeNull()
    fireEvent.click(screen.getByRole("tab", { name: "Sets" }))
    expect(screen.getByRole("button", { name: "All photos" })).toBeTruthy()
    fireEvent.click(screen.getByRole("tab", { name: "Snapshots" }))
    expect(screen.getByRole("button", { name: "New snapshot" })).toBeTruthy()
    expect(screen.getByText("No snapshots yet.")).toBeTruthy()
  })
})
