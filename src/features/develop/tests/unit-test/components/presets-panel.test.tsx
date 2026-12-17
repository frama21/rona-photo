/** The desktop Presets panel (list, hover preview, save / import / export) and the desktop camera profile list. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { createDefaultEditSettings, PANEL_LABELS } from "@/core/entities/edit-settings"
import { RAW_PROCESS_VERSION } from "@/core/entities/image-record"
import { BUILT_IN_PRESETS, type Preset } from "@/core/entities/preset"
import { editSettingsToXmpString } from "@/core/entities/xmp"
import { currentDialog, settleDialog } from "@/shared/components/ui/services/confirm-dialog.service"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"
import { makeImageRecord } from "@/test/factories"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import { resetStore } from "../../../../../test/store-test-utils"
import { useEditorStore } from "../../../stores"

const renders: number[] = []
await mockModule("@/shared/services/catalog", () => ({
  renderSettingsPreview: async (_img: unknown, settings: { exposure: number }) => {
    renders.push(settings.exposure)
    return "blob:hover"
  },
  importLutFile: async () => "new.cube"
}))

const { PresetsPanel } = await import("../../../components/presets/components/PresetsPanel")
const { PresetFolderGroup } = await import("../../../components/presets/components/PresetFolderGroup")
const { ProfilePanel } = await import("../../../components/presets/components/ProfilePanel")
const { DEFAULT_SAVE_PANELS } = await import("../../../components/presets/constants")

const ed = () => useEditorStore.getState()
const photo = () => useAppStore.getState().catalog.images.find(i => i.id === "a")!
const labels = () => photo().history.map(h => h.label)
const toasts = () => getSnapshot().map(t => `${t.type}:${t.title}${t.description ? `:${t.description}` : ""}`)
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 20)))
const userPreset = (id: string, folder = "Mine"): Preset => ({
  id,
  name: `Mine ${id}`,
  folder,
  category: "user",
  createdAt: "2026-01-01T00:00:00.000Z",
  panels: ["light"],
  settings: { exposure: 1.5 }
})
const withWindow = (name: string, value: unknown) =>
  Object.defineProperty(window, name, { value, configurable: true, writable: true })

beforeEach(() => {
  resetStore(["a"])
  useAppStore.getState().catalog.updateImage("a", { isRaw: true, processVersion: RAW_PROCESS_VERSION })
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  renders.length = 0
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, "showSaveFilePicker")
  getSnapshot().forEach(t => dismissToast(t.id))
  while (currentDialog()) settleDialog(false)
})

describe("PresetsPanel list", () => {
  it("lists the built-in presets by folder, says there are no user presets yet, and has a LUT section", () => {
    render(<PresetsPanel />)
    expect(screen.getByText("Built-in")).toBeTruthy()
    expect(screen.getByRole("button", { name: BUILT_IN_PRESETS[0].name })).toBeTruthy()
    expect(screen.getByText("No user presets yet. Click Save to create one.")).toBeTruthy()
    expect(screen.getByRole("region", { name: "LUT" })).toBeTruthy()
    expect(screen.getByText("Hover a preset to preview")).toBeTruthy()
  })

  it("hovering a preset previews the photo with it, and leaving puts the hint back", async () => {
    render(<PresetsPanel />)
    const first = BUILT_IN_PRESETS[0]
    const row = screen.getByRole("button", { name: first.name }).closest("li")!
    fireEvent.mouseEnter(row)
    expect(screen.getAllByText(first.name).length).toBeGreaterThan(1) // row and the preview's caption
    await waitUntil(() => expect(document.querySelector("img[src='blob:hover']") === null).toBe(false))
    expect(renders).toEqual([first.settings.exposure ?? 0])
    fireEvent.mouseLeave(row)
    await settle()
    expect(screen.getByText("Hover a preset to preview")).toBeTruthy()
  })

  it("clicking a preset applies it to the open photo", () => {
    render(<PresetsPanel />)
    fireEvent.click(screen.getByRole("button", { name: BUILT_IN_PRESETS[0].name }))
    expect(labels()).toEqual([`Applied Preset "${BUILT_IN_PRESETS[0].name}"`])
  })

  it("built-in presets cannot be deleted; user presets are grouped by folder and can", async () => {
    const { catalog } = useAppStore.getState()
    catalog.addPreset(userPreset("u1"))
    catalog.addPreset(userPreset("u2", "Other"))
    render(<PresetsPanel />)
    expect(screen.queryByText("No user presets yet. Click Save to create one.") === null).toBe(true)
    expect(screen.getByRole("group", { name: "Mine" }).textContent).toContain("Mine u1")
    expect(screen.getByRole("group", { name: "Other" }).textContent).toContain("Mine u2")
    expect(screen.queryByRole("button", { name: `Delete preset ${BUILT_IN_PRESETS[0].name}` }) === null).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Delete preset Mine u1" }))
    expect(currentDialog()?.title).toBe('Delete preset "Mine u1"?')
    settleDialog(false)
    await settle()
    expect(useAppStore.getState().catalog.presets).toHaveLength(2)
    fireEvent.click(screen.getByRole("button", { name: "Delete preset Mine u1" }))
    settleDialog(true)
    await settle()
    expect(useAppStore.getState().catalog.presets.map(p => p.id)).toEqual(["u2"])
    expect(toasts()).toEqual(['info:Deleted preset "Mine u1"'])
  })

  it("the compact panel swaps the list for the preview gallery and has no LUT list", () => {
    render(<PresetsPanel compact />)
    expect(screen.getByRole("group", { name: "Presets" })).toBeTruthy()
    expect(screen.queryByText("Built-in") === null).toBe(true)
    expect(screen.queryByRole("region", { name: "LUT" }) === null).toBe(true)
  })

  it("shows no gallery or preview while no photo is open", () => {
    ed().closeEditor()
    render(<PresetsPanel compact />)
    expect(screen.queryByRole("group", { name: "Presets" }) === null).toBe(true)
  })
})

describe("PresetFolderGroup", () => {
  it("names the folder and applies a row", () => {
    useAppStore.getState().catalog.addPreset(userPreset("u1"))
    render(<PresetFolderGroup folder="Looks" presets={[userPreset("u1")]} deletable={false} />)
    expect(screen.getByRole("group", { name: "Looks" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Mine u1" }))
    expect(ed().editSettings.exposure).toBe(1.5)
  })
})

describe("PresetsPanel save", () => {
  const nameField = () => screen.getByRole("textbox", { name: "Name" })
  const saveButton = () => within(screen.getByRole("dialog")).getByRole("button", { name: "Save preset" })
  /** A click on the label ticks or unticks its box (a click on the box inside a label would count twice in happy-dom). */
  const toggle = (box: HTMLElement) => fireEvent.click(box.closest("label")!)
  const open = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    await screen.findByRole("dialog")
  }

  it("needs a name and at least one panel before it can save", async () => {
    render(<PresetsPanel />)
    await open()
    expect(saveButton().hasAttribute("disabled")).toBe(true)
    fireEvent.change(nameField(), { target: { value: "  " } })
    expect(saveButton().hasAttribute("disabled")).toBe(true)
    fireEvent.change(nameField(), { target: { value: "Moody" } })
    expect(saveButton().hasAttribute("disabled")).toBe(false)
    for (const box of screen.getAllByRole("checkbox")) if (box.getAttribute("aria-checked") === "true") toggle(box)
    expect(saveButton().hasAttribute("disabled")).toBe(true)
  })

  it("offers every panel with the default ones ticked, and the default folder", async () => {
    render(<PresetsPanel />)
    await open()
    const boxes = screen.getAllByRole("checkbox")
    expect(boxes).toHaveLength(Object.keys(PANEL_LABELS).length)
    expect(boxes.filter(b => b.getAttribute("aria-checked") === "true")).toHaveLength(DEFAULT_SAVE_PANELS.length)
    expect(screen.getByRole("textbox", { name: "Folder" })).toHaveProperty("value", "My Presets")
  })

  it("saves the ticked panels of the current settings as a user preset and tells the user", async () => {
    ed().setAdjustment("exposure", 0.8)
    ed().setAdjustment("contrast", 20)
    render(<PresetsPanel />)
    await open()
    fireEvent.change(nameField(), { target: { value: "  Moody  " } })
    fireEvent.change(screen.getByRole("textbox", { name: "Folder" }), { target: { value: "  " } })
    // Untick every panel but Light.
    const boxes = screen.getAllByRole("checkbox")
    const light = PANEL_LABELS.light
    for (const box of boxes)
      if (box.getAttribute("aria-checked") === "true" && box.getAttribute("aria-label") !== light) toggle(box)
    fireEvent.click(saveButton())
    const [saved] = useAppStore.getState().catalog.presets
    expect([saved.name, saved.folder, saved.category, saved.panels]).toEqual([
      "Moody",
      "My Presets",
      "user",
      ["light"]
    ])
    expect(saved.settings.exposure).toBe(0.8)
    expect(saved.settings.contrast).toBe(20)
    expect(saved.settings.temp).toBeUndefined() // Color was left out
    expect(toasts()).toEqual(['success:Preset "Moody" saved'])
    await waitUntil(() => expect(screen.queryByRole("dialog") === null).toBe(true))
    // The list shows it right away, in its folder.
    expect(screen.getByRole("group", { name: "My Presets" }).textContent).toContain("Moody")
  })

  it("a ticked panel can be unticked and ticked again; Cancel saves nothing and a reopened dialog starts clean", async () => {
    render(<PresetsPanel />)
    await open()
    const [first] = screen.getAllByRole("checkbox")
    const before = first.getAttribute("aria-checked")
    toggle(first)
    expect(screen.getAllByRole("checkbox")[0].getAttribute("aria-checked")).not.toBe(before)
    toggle(screen.getAllByRole("checkbox")[0])
    expect(screen.getAllByRole("checkbox")[0].getAttribute("aria-checked")).toBe(before)
    fireEvent.change(nameField(), { target: { value: "Draft" } })
    fireEvent.change(screen.getByRole("textbox", { name: "Folder" }), { target: { value: "Elsewhere" } })
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }))
    await waitUntil(() => expect(screen.queryByRole("dialog") === null).toBe(true))
    expect(useAppStore.getState().catalog.presets).toHaveLength(0)
    await open()
    expect(nameField()).toHaveProperty("value", "")
    expect(screen.getByRole("textbox", { name: "Folder" })).toHaveProperty("value", "My Presets")
  })
})

describe("PresetsPanel import and export", () => {
  const input = (container: HTMLElement) => container.querySelector<HTMLInputElement>("input[type=file]")!
  const pick = (container: HTMLElement, file: unknown) =>
    fireEvent.change(input(container), { target: { files: [file] } })

  it("the Import button opens the file picker for presets", () => {
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {})
    const { container } = render(<PresetsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Import presets from file" }))
    expect(click).toHaveBeenCalledTimes(1)
    expect(input(container).accept).toBe(".json,.xmp,.lrtemplate")
  })

  it("imports a JSON file into the user presets and reports the count", async () => {
    const { container } = render(<PresetsPanel />)
    const json = JSON.stringify([
      { name: "A", settings: { exposure: 1 } },
      { name: "B", settings: { exposure: 2 } }
    ])
    pick(container, new File([json], "mine.json"))
    await settle()
    expect(useAppStore.getState().catalog.presets.map(p => p.name)).toEqual(["A", "B"])
    expect(toasts()).toEqual(["success:Imported 2 presets from JSON"])
  })

  it("names the format of an .xmp and a .lrtemplate import", async () => {
    const { container } = render(<PresetsPanel />)
    const settings = createDefaultEditSettings()
    settings.exposure = 0.5
    pick(
      container,
      new File([editSettingsToXmpString(makeImageRecord("x", { editSettings: settings }))], "Soft.xmp")
    )
    await settle()
    expect(toasts()).toEqual(["success:Imported 1 preset from XMP"])
    getSnapshot().forEach(t => dismissToast(t.id))
    pick(container, new File(["s = { value = { settings = { Exposure2012 = 0.3, }, }, }"], "Punch.lrtemplate"))
    await settle()
    expect(toasts()).toEqual(["success:Imported 1 preset from .lrtemplate preset"])
    expect(useAppStore.getState().catalog.presets.map(p => p.name)).toEqual(["Soft", "Punch"])
  })

  it("reports a file that cannot be read, whatever it throws", async () => {
    const { container } = render(<PresetsPanel />)
    pick(container, new File(["nope"], "bad.json"))
    await settle()
    expect(toasts()).toEqual(["error:Preset import failed:File is not valid JSON."])
    getSnapshot().forEach(t => dismissToast(t.id))
    pick(container, { name: "odd.json", text: () => Promise.reject("boom") })
    await settle()
    expect(toasts()).toEqual(["error:Preset import failed:Unknown error"])
    expect(useAppStore.getState().catalog.presets).toHaveLength(0)
  })

  it("ignores an empty pick", async () => {
    const { container } = render(<PresetsPanel />)
    fireEvent.change(input(container), { target: { files: [] } })
    await settle()
    expect(toasts()).toEqual([])
  })

  it("export is off without user presets", () => {
    render(<PresetsPanel />)
    expect(screen.getByRole("button", { name: "Export presets to file" }).hasAttribute("disabled")).toBe(true)
  })

  it("exports the user presets as a JSON file and says how many", async () => {
    const written: Blob[] = []
    const names: string[] = []
    withWindow("showSaveFilePicker", async (o: { suggestedName: string }) => {
      names.push(o.suggestedName)
      return {
        createWritable: async () => ({ write: async (b: Blob) => void written.push(b), close: async () => {} })
      }
    })
    useAppStore.getState().catalog.addPreset(userPreset("u1"))
    render(<PresetsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Export presets to file" }))
    await waitUntil(() => expect(toasts()).toEqual(["success:Exported 1 preset"]))
    expect(names).toEqual(["rona-presets.json"])
    const file = JSON.parse(await written[0].text())
    expect(file).toMatchObject({ app: "RONA", type: "presets" })
    expect(file.presets.map((p: Preset) => p.name)).toEqual(["Mine u1"])
  })

  it("says nothing when the save dialog is cancelled", async () => {
    withWindow("showSaveFilePicker", async () => {
      throw new DOMException("closed", "AbortError")
    })
    useAppStore.getState().catalog.addPreset(userPreset("u1"))
    render(<PresetsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Export presets to file" }))
    await settle()
    expect(toasts()).toEqual([])
  })
})

describe("ProfilePanel", () => {
  it("renders nothing without an open photo", () => {
    ed().closeEditor()
    const { container } = render(<ProfilePanel />)
    expect(container.textContent).toBe("")
  })

  it("says profiles are for RAW photos only on another kind of photo", () => {
    useAppStore.getState().catalog.updateImage("a", { isRaw: false })
    render(<ProfilePanel />)
    expect(screen.getByText("Profiles apply to RAW photos only.")).toBeTruthy()
  })

  it("lists the profiles with the current one selected and switches on click as one labelled step", () => {
    render(<ProfilePanel />)
    expect(screen.getByText("Hover a profile to preview it")).toBeTruthy()
    expect(screen.getByRole("button", { name: "RONA Color" }).getAttribute("aria-current")).toBe("true")
    expect(screen.getByRole("slider", { name: "Amount" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "RONA Color" }))
    expect(labels()).toEqual([])
    fireEvent.click(screen.getByRole("button", { name: "RONA Neutral" }))
    expect(ed().editSettings.cameraProfile.id).toBe("rona-neutral")
    expect(labels()).toEqual(["Profile RONA Neutral"])
    expect(screen.getByRole("button", { name: "RONA Neutral" }).getAttribute("aria-current")).toBe("true")
  })

  it("hovering a profile previews the photo with it, leaving clears it", async () => {
    render(<ProfilePanel />)
    const row = screen.getByRole("button", { name: "Linear" }).closest("li")!
    fireEvent.mouseEnter(row)
    await waitUntil(() => expect(document.querySelector("img[src='blob:hover']") === null).toBe(false))
    fireEvent.mouseLeave(row)
    await waitUntil(() => expect(screen.getByText("Hover a profile to preview it")).toBeTruthy())
  })
})
