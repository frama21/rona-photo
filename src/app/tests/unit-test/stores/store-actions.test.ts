/** Small store actions: copy/paste of develop settings, project naming and settings, the LUT list, preferences and panels. */
import { beforeEach, describe, expect, it } from "bun:test"
import { resetStore } from "../../../../test/store-test-utils"
import { on } from "@/shared/events"

let store: ReturnType<typeof resetStore>
const cat = () => store.getState().catalog
const ui = () => store.getState().ui
const img = (id: string) => cat().images.find(i => i.id === id)!
beforeEach(() => {
  store = resetStore(["a", "b", "c"])
})

describe("copy and paste of develop settings", () => {
  beforeEach(() => {
    cat().updateImage("a", { editSettings: { ...img("a").editSettings, exposure: 1.5 } })
  })

  it("keeps a copy of a photo's settings and ignores an unknown photo", () => {
    cat().copyEditSettings("missing")
    expect(cat().copiedEditSettings).toBeNull()
    cat().copyEditSettings("a")
    expect(cat().copiedEditSettings?.exposure).toBe(1.5)
    cat().updateImage("a", { editSettings: { ...img("a").editSettings, exposure: -1 } })
    expect(cat().copiedEditSettings?.exposure).toBe(1.5) // a snapshot, not a reference
  })

  it("pastes only onto the named photos, as one history step and one undo level", () => {
    const seen: unknown[] = []
    const off = on("images-changed", p => void seen.push(p))
    cat().pasteEditSettings(["b"])
    expect(img("b").editSettings.exposure).toBe(0) // nothing copied yet: nothing happens
    expect(seen).toEqual([])
    cat().copyEditSettings("a")
    cat().pasteEditSettings(["b"])
    off()
    expect(img("b").editSettings.exposure).toBe(1.5)
    expect(img("b").history.at(-1)?.label).toBe("Paste Settings")
    expect(img("c").editSettings.exposure).toBe(0)
    expect(seen).toEqual([{ ids: ["b"] }])
    expect(cat().undoLastBatch()).toEqual({ undone: 1, skipped: 0 })
    expect(img("b").editSettings.exposure).toBe(0)
  })
})

describe("project naming and settings", () => {
  it("renames the open project with a trimmed name, and ignores a blank one", () => {
    cat().renameProject("  Bali  ")
    expect(cat().projectName).toBe("Bali")
    cat().renameProject("   ")
    expect(cat().projectName).toBe("Bali")
  })

  it("does not rename a read-only project or one that is closed", () => {
    store.setState(s => ({ catalog: { ...s.catalog, readOnly: true } }))
    cat().renameProject("Other")
    expect(cat().projectName).toBe("Test")
    store.setState(s => ({ catalog: { ...s.catalog, readOnly: false } }))
    cat().closeProject()
    cat().renameProject("Other")
    expect(cat().projectName).toBe("")
  })

  it("merges updates into the project settings", () => {
    cat().updateProjectSettings({ previewResolution: 2560 })
    expect(cat().projectSettings).toEqual({ mode: "opfs", previewResolution: 2560, writeSidecars: true })
  })

  it("lists a LUT once and forgets it again", () => {
    cat().addLut("warm.cube")
    cat().addLut("warm.cube")
    cat().addLut("cool.cube")
    expect(cat().luts).toEqual(["warm.cube", "cool.cube"])
    cat().removeLut("warm.cube")
    expect(cat().luts).toEqual(["cool.cube"])
  })
})

describe("preferences and panels", () => {
  it("stores each toggle it is given", () => {
    ui().setNotifyOnExport(true)
    ui().setMobileHistogram(false)
    ui().setShowShortcutHints(false)
    expect([ui().notifyOnExport, ui().mobileHistogram, ui().showShortcutHints]).toEqual([true, false, false])
  })

  it("floats the right panel by toggle or by choice", () => {
    ui().toggleRightPanelFloating()
    expect(ui().rightPanelFloating).toBe(true)
    ui().toggleRightPanelFloating()
    expect(ui().rightPanelFloating).toBe(false)
    ui().setRightPanelFloating(true)
    expect(ui().rightPanelFloating).toBe(true)
  })
})
