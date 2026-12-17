/** What each shortcut action does to the stores (UID §11.1), without going through the keyboard. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { resetStore } from "@/test/store-test-utils"
import { makeImageRecord } from "@/test/factories"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import { runAction } from "@/app/router/layouts/helpers"
import { on } from "@/shared/events"
import type { ShortcutAction } from "@/app/config"

let store: ReturnType<typeof resetStore>
const c = () => store.getState().catalog
const ui = () => store.getState().ui
const run = (action: ShortcutAction) => runAction(action, store.getState())
const image = (id: string) => c().images.find(i => i.id === id)!

beforeEach(() => {
  store = resetStore()
  // Grid order (newest import first): a, b, c.
  store.setState(s => ({
    catalog: {
      ...s.catalog,
      images: ["a", "b", "c"].map((id, i) =>
        makeImageRecord(id, { importDate: `2026-01-0${3 - i}T00:00:00.000Z` })
      )
    }
  }))
})
afterEach(() => unstubAllGlobals())

describe("views", () => {
  it("grid and loupe switch the catalog view and go back to the library", () => {
    ui().setView("develop")
    expect(run("loupeView")).toBe(true)
    expect(c().view).toBe("loupe")
    expect(ui().view).toBe("library")
    ui().setView("develop")
    expect(run("gridView")).toBe(true)
    expect(c().view).toBe("grid")
    expect(ui().view).toBe("library")
  })

  it("develop needs an active photo and is not consumed without one", () => {
    ui().setView("library")
    expect(run("developView")).toBe(false)
    expect(ui().view).toBe("library")
    c().selectImage("b")
    expect(run("developView")).toBe(true)
    expect(ui().view).toBe("develop")
  })

  it("opens the shortcut reference and toggles lights out", () => {
    expect(run("shortcutsHelp")).toBe(true)
    expect(ui().shortcutsHelpOpen).toBe(true)
    expect(run("lightsOut")).toBe(true)
    expect(ui().lightsOut).toBe(true)
    run("lightsOut")
    expect(ui().lightsOut).toBe(false)
  })

  it("quick export opens the export dialog", () => {
    expect(run("quickExport")).toBe(true)
    expect(ui().exportDialogOpen).toBe(true)
  })
})

describe("fullscreen", () => {
  const fullscreen = document as unknown as { exitFullscreen?: () => Promise<void> }
  const root = document.documentElement as unknown as { requestFullscreen?: () => Promise<void> }
  afterEach(() => {
    delete fullscreen.exitFullscreen
    delete root.requestFullscreen
  })

  it("enters fullscreen when not in it and leaves when in it, swallowing refusals", async () => {
    const refuse = async () => {
      throw new Error("refused")
    }
    const enter = vi.fn(refuse)
    const exit = vi.fn(refuse)
    root.requestFullscreen = enter
    fullscreen.exitFullscreen = exit
    expect(run("fullscreen")).toBe(true)
    expect(enter).toHaveBeenCalledTimes(1)
    expect(exit).not.toHaveBeenCalled()

    stubGetter(document, "fullscreenElement", () => document.body)
    expect(run("fullscreen")).toBe(true)
    expect(exit).toHaveBeenCalledTimes(1)
    expect(enter).toHaveBeenCalledTimes(1)
    await Promise.resolve() // the swallowed rejections settle without an unhandled error
  })
})

describe("ratings, labels and flags", () => {
  it("applies to the selection, else to the active photo, and does nothing with neither", () => {
    expect(run("rate3")).toBe(true) // nothing selected, nothing active
    expect(c().images.map(i => i.rating)).toEqual([0, 0, 0])

    c().focusImage("c")
    run("rate3")
    expect(c().images.map(i => i.rating)).toEqual([0, 0, 3])

    c().selectAll(["a", "b"])
    run("rate5")
    expect(c().images.map(i => i.rating)).toEqual([5, 5, 3])
  })

  it.each([
    ["rate1", 1],
    ["rate2", 2],
    ["rate3", 3],
    ["rate4", 4],
    ["rate5", 5]
  ] as const)("%s sets %i stars, and pressing it again clears them", (action, stars) => {
    c().selectImage("a")
    run(action)
    expect(image("a").rating).toBe(stars)
    run(action)
    expect(image("a").rating).toBe(0)
  })

  it("rate0 clears the rating", () => {
    c().selectImage("a")
    run("rate4")
    run("rate0")
    expect(image("a").rating).toBe(0)
  })

  it.each([
    ["labelRed", "red"],
    ["labelYellow", "yellow"],
    ["labelGreen", "green"],
    ["labelBlue", "blue"],
    ["labelPurple", "purple"]
  ] as const)("%s sets the %s label, and pressing it again removes it", (action, label) => {
    c().selectImage("a")
    run(action)
    expect(image("a").colorLabel).toBe(label)
    run(action)
    expect(image("a").colorLabel).toBe("none")
  })

  it("flags pick and reject toggle, and unflag clears; none of them act without a target", () => {
    run("flagPick")
    expect(c().images.map(i => i.flag)).toEqual(["none", "none", "none"])

    c().selectImage("b")
    run("flagPick")
    expect(image("b").flag).toBe("pick")
    run("flagPick")
    expect(image("b").flag).toBe("none")
    run("flagReject")
    expect(image("b").flag).toBe("reject")
    run("flagReject")
    run("flagPick")
    run("flagUnflag")
    expect(image("b").flag).toBe("none")
  })

  it("label and rating keys do nothing without a target", () => {
    run("labelRed")
    run("rate2")
    expect(c().images.every(i => i.colorLabel === "none" && i.rating === 0)).toBe(true)
  })
})

describe("selection and stepping", () => {
  it("select all takes the visible photos in grid order and deselect empties the selection", () => {
    expect(run("selectAll")).toBe(true)
    expect(c().selectedImageIds).toEqual(["a", "b", "c"])
    expect(run("deselect")).toBe(true)
    expect(c().selectedImageIds).toEqual([])
  })

  it("next and previous walk the visible photos and stop at the ends", () => {
    run("nextImage") // nothing active: the first one
    expect(c().activeImageId).toBe("a")
    run("nextImage")
    run("nextImage")
    expect(c().activeImageId).toBe("c")
    expect(run("nextImage")).toBe(true) // consumed, but there is no further photo
    expect(c().activeImageId).toBe("c")
    run("prevImage")
    expect(c().activeImageId).toBe("b")
    run("prevImage")
    run("prevImage")
    expect(c().activeImageId).toBe("a")
  })

  it("previous with nothing active starts from the last photo; an empty grid has nowhere to go", () => {
    run("prevImage")
    expect(c().activeImageId).toBe("c")
    store.setState(s => ({ catalog: { ...s.catalog, images: [], activeImageId: null } }))
    expect(run("nextImage")).toBe(true)
    expect(c().activeImageId).toBeNull()
  })
})

describe("undo and redo", () => {
  it("in the library undo brings back the last removal; with nothing to undo it is not consumed", () => {
    ui().setView("library")
    expect(run("undo")).toBe(false)
    c().removeImages(["b"], { undoable: true })
    expect(c().images.map(i => i.id)).toEqual(["a", "c"])
    expect(run("undo")).toBe(true)
    expect(c().images.map(i => i.id)).toEqual(["a", "b", "c"])
  })

  it("in develop undo and redo go to the editor, and redo is left alone in the library", () => {
    const seen: string[] = []
    const off = on("shortcut", ({ action }) => void seen.push(action))
    ui().setView("library")
    expect(run("redo")).toBe(false)
    ui().setView("develop")
    expect(run("undo")).toBe(true)
    expect(run("redo")).toBe(true)
    off()
    expect(seen).toEqual(["undo", "redo"])
  })

  it.each([
    "beforeAfter",
    "zoomIn",
    "zoomOut",
    "zoomFit",
    "cropTool",
    "spotTool",
    "redEyeTool",
    "brushTool",
    "linearTool",
    "radialTool"
  ] as const)("%s is consumed in every view and handed to the editor", action => {
    const seen: string[] = []
    const off = on("shortcut", e => void seen.push(e.action))
    ui().setView("library")
    expect(run(action)).toBe(true)
    off()
    expect(seen).toEqual([action])
  })
})
