import { describe, it, expect, beforeEach, vi } from "vitest"
import { resetStore } from "../../../../tests/store-test-utils"
import { registerOperationCancel } from "@/shared/services/operation-cancel.service"
import { normalizeAccent, normalizeLocale } from "@/app/stores/ui.store"
import { hasUnsavedWork } from "@/app/stores/helpers/unsaved-work.helpers"
import { getLocale, setLocale as applyLocale } from "@/shared/i18n"

let store: ReturnType<typeof resetStore>
const ui = () => store.getState().ui
const st = () => store.getState().status
beforeEach(() => {
  store = resetStore()
})

describe("ui slice", () => {
  it("clamps and rounds the default export quality to 1..100", () => {
    ui().setDefaultExportQuality(150)
    expect(ui().defaultExportQuality).toBe(100)
    ui().setDefaultExportQuality(0)
    expect(ui().defaultExportQuality).toBe(1)
    ui().setDefaultExportQuality(84.6)
    expect(ui().defaultExportQuality).toBe(85)
  })

  it("preferences change and resetPreferences restores every shipped default, incl. transient modes", () => {
    ui().setTheme("light")
    ui().setAccentColor("teal")
    ui().setGpuBackend("webgl2")
    ui().setOpenPanels(["light", "color"])
    ui().setShortcutOverride("undo" as never, { key: "u" } as never)
    ui().toggleLightsOut()
    ui().setAutoSync(true)
    ui().resetPreferences()
    expect([ui().theme, ui().accentColor, ui().gpuBackend]).toEqual(["dark", "ember", "auto"])
    expect(ui().openPanels).toEqual(["light"])
    expect(ui().shortcutOverrides).toEqual({})
    expect([ui().lightsOut, ui().autoSync]).toEqual([false, false])
  })

  it("accent ids: the three suite ids are kept; a missing or retired id (v1.x amber) resolves to ember", () => {
    for (const id of ["ember", "teal", "blue"]) expect(normalizeAccent(id)).toBe(id)
    for (const bad of ["amber", "violet", "emerald", "rose", "", "purple", undefined, null, 7])
      expect(normalizeAccent(bad)).toBe("ember")
  })

  it("locale: setLocale stores the choice and switches the runtime; unknown stored values resolve to the browser language", async () => {
    expect(normalizeLocale("id")).toBe("id")
    expect(normalizeLocale("en")).toBe("en")
    for (const bad of ["fr", "", undefined, null, 3]) expect(normalizeLocale(bad)).toBe("en") // jsdom: en-US
    ui().setLocale("id")
    expect(ui().locale).toBe("id")
    await applyLocale("id") // queued behind the action's own switch
    expect(getLocale()).toBe("id")
    ui().setLocale("en")
    await applyLocale("en")
    expect(getLocale()).toBe("en")
  })

  it("shortcut overrides can be set, cleared with null and reset", () => {
    ui().setShortcutOverride("undo" as never, { key: "u" } as never)
    expect(ui().shortcutOverrides).toHaveProperty("undo")
    ui().setShortcutOverride("undo" as never, null)
    expect(ui().shortcutOverrides).toEqual({})
    ui().setShortcutOverride("redo" as never, { key: "r" } as never)
    ui().resetShortcutOverrides()
    expect(ui().shortcutOverrides).toEqual({})
  })

  it("dialogs, drawers and panels toggle", () => {
    const before = ui().sidebarOpen
    ui().toggleSidebar()
    ui().togglePanel()
    ui().toggleFilmstrip()
    expect([ui().sidebarOpen, ui().panelOpen, ui().filmstripVisible]).toEqual([!before, false, false])
    ui().setImportDialogOpen(true)
    ui().setExportDialogOpen(true)
    ui().setShortcutsHelpOpen(true)
    expect([ui().importDialogOpen, ui().exportDialogOpen, ui().shortcutsHelpOpen]).toEqual([true, true, true])
  })

  it("settings opens straight to a section; the enhance dialog carries its targets", () => {
    ui().setSettingsOpen(true, "about")
    expect([ui().settingsOpen, ui().settingsSection]).toEqual([true, "about"])
    ui().setSettingsOpen(false)
    ui().setSettingsSection("storage")
    expect(ui().settingsSection).toBe("storage")
    ui().openEnhanceDialog(["a", "b"])
    expect([ui().enhanceDialogOpen, ui().enhanceTargetIds]).toEqual([true, ["a", "b"]])
    ui().closeEnhanceDialog()
    expect(ui().enhanceDialogOpen).toBe(false)
  })
})

describe("status slice", () => {
  it("operations run, progress, complete (finished ones are dropped) or fail (failures stay until dismissed)", () => {
    st().startOperation("x", "Exporting")
    st().startOperation("y", "Enhancing")
    st().updateOperation("x", 40, "Exporting 2/5")
    expect(st().operations.find(o => o.id === "x")).toMatchObject({
      progress: 40,
      label: "Exporting 2/5",
      state: "running"
    })
    st().completeOperation("x")
    expect(st().operations.find(o => o.id === "x")).toMatchObject({ progress: 100, state: "done" })
    st().failOperation("y", "boom")
    expect(st().operations.find(o => o.id === "y")).toMatchObject({ state: "error", error: "boom" })
    st().startOperation("z", "Next")
    st().completeOperation("z")
    expect(st().operations.map(o => o.id)).toEqual(["y", "z"])
  })

  it("restarting an operation resets it", () => {
    st().startOperation("x", "A")
    st().failOperation("x", "e")
    st().startOperation("x", "B")
    expect(st().operations).toEqual([{ id: "x", label: "B", progress: 0, state: "running", error: undefined }])
  })

  it("cancel invokes the registered canceller and relabels a running operation", () => {
    const cancel = vi.fn()
    st().startOperation("x", "Exporting")
    registerOperationCancel("x", cancel)
    st().markCancellable("x")
    expect(st().operations[0].cancellable).toBe(true)
    st().cancelOperation("x")
    expect(cancel).toHaveBeenCalledOnce()
    expect(st().operations[0]).toMatchObject({ label: "Cancelling…", cancellable: false })
  })

  it("dbSaveStatus is settable", () => {
    st().setDbSaveStatus("error")
    expect(st().dbSaveStatus).toBe("error")
  })
})

describe("failed operations and unsaved work", () => {
  it("a failed op survives later completions until it is dismissed", () => {
    st().startOperation("a", "Enhancing")
    st().failOperation("a", "model not installed")
    st().startOperation("b", "Importing")
    st().completeOperation("b")
    expect(st().operations.map(o => [o.id, o.state])).toEqual([
      ["a", "error"],
      ["b", "done"]
    ])
    st().dismissOperation("a")
    expect(st().operations.map(o => o.id)).toEqual(["b"])
  })

  it("leaving is only confirmed while a save is pending/failed or a user-started job runs", () => {
    expect(hasUnsavedWork(store.getState())).toBe(false)
    st().setDbSaveStatus("saving")
    expect(hasUnsavedWork(store.getState())).toBe(true)
    st().setDbSaveStatus("saved")
    expect(hasUnsavedWork(store.getState())).toBe(false)
    st().setDbSaveStatus("error")
    expect(hasUnsavedWork(store.getState())).toBe(true)
    st().setDbSaveStatus("idle")
    st().startOperation("rebuild", "Rebuilding previews")
    expect(hasUnsavedWork(store.getState())).toBe(false) // not cancellable: a background job
    st().markCancellable("rebuild")
    expect(hasUnsavedWork(store.getState())).toBe(true)
  })
})
