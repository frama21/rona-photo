import { describe, it, expect, beforeEach, vi } from "vitest"
import { resetStore } from "./store-test-utils"
import { registerOperationCancel } from "@shared/lib/operation-cancel"
import { normalizeAccent, normalizeLocale } from "../slices/ui-slice"
import { getLocale, setLocale as applyLocale } from "@shared/i18n"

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
    ui().setAccentColor("rose")
    ui().setDensity("compact")
    ui().setGpuBackend("webgl2")
    ui().setOpenPanels(["light", "color"])
    ui().setShortcutOverride("undo" as never, { key: "u" } as never)
    ui().toggleLightsOut()
    ui().setAutoSync(true)
    ui().resetPreferences()
    expect([ui().theme, ui().accentColor, ui().density, ui().gpuBackend]).toEqual([
      "dark",
      "blue",
      "normal",
      "auto"
    ])
    expect(ui().openPanels).toEqual(["light"])
    expect(ui().shortcutOverrides).toEqual({})
    expect([ui().lightsOut, ui().autoSync]).toEqual([false, false])
  })

  it("accent ids: the four v2 ids are kept; a missing or retired id (v1.x amber) resolves to blue", () => {
    for (const id of ["blue", "violet", "emerald", "rose"]) expect(normalizeAccent(id)).toBe(id)
    for (const bad of ["amber", "", "purple", undefined, null, 7]) expect(normalizeAccent(bad)).toBe("blue")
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
    ui().setMobileBottomSheet("tools")
    ui().setMobileSidebarOpen(true)
    expect([
      ui().importDialogOpen,
      ui().exportDialogOpen,
      ui().shortcutsHelpOpen,
      ui().mobileBottomSheet,
      ui().mobileSidebarOpen
    ]).toEqual([true, true, true, "tools", true])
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
  it("operations run, progress, complete (finished ones are dropped) or fail", () => {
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
    expect(st().operations.map(o => o.id)).toEqual(["z"])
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
