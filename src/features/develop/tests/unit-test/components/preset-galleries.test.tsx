/** The phone's look strips: presets, LUTs and camera profiles as tiles of the open photo, with tap, long-press and import. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { BUILT_IN_PRESETS, type Preset } from "@/core/entities/preset"
import { RAW_PROCESS_VERSION } from "@/core/entities/image-record"
import { currentDialog, settleDialog } from "@/shared/components/ui/services/confirm-dialog.service"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import { resetStore } from "../../../../../test/store-test-utils"
import { useEditorStore } from "../../../stores"

const catalog = { lut: (async () => "new.cube") as (file: File) => Promise<string> }
await mockModule("@/shared/services/catalog", () => ({
  renderSettingsPreview: async () => "blob:tile",
  importLutFile: (file: File) => catalog.lut(file)
}))

const { tileCache } = await import("../../../components/presets/services")
const { LookTile, PresetGallery } = await import("../../../components/presets/components/PresetGallery")
const { LutGallery } = await import("../../../components/presets/components/LutGallery")
const { ProfileGallery } = await import("../../../components/presets/components/ProfileGallery")
const { groupByFolder } = await import("../../../components/presets/helpers")

const ed = () => useEditorStore.getState()
const photo = () => useAppStore.getState().catalog.images.find(i => i.id === "a")!
const labels = () => photo().history.map(h => h.label)
const toasts = () => getSnapshot().map(t => `${t.type}:${t.title}${t.description ? `:${t.description}` : ""}`)
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 20)))
const tile = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}$`) })

/** Holds a pointer on an element past the long-press delay, then lets go. */
async function longPress(el: HTMLElement) {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 5, clientY: 5, button: 0 })
  await act(() => new Promise<void>(resolve => setTimeout(resolve, 560)))
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 5, clientY: 5 })
}

/** The open photo's live record, as the Develop page passes it down. */
function PresetsOfPhoto() {
  const image = useAppStore(s => s.catalog.images.find(i => i.id === "a")!)
  const presets = useAppStore(s => s.catalog.presets)
  return <PresetGallery image={image} userPresets={presets} />
}

const userPreset = (id: string, folder: string): Preset => ({
  id,
  name: `Mine ${id}`,
  folder,
  category: "user",
  createdAt: "2026-01-01T00:00:00.000Z",
  panels: ["light"],
  settings: { exposure: 1.5 }
})

beforeEach(() => {
  resetStore(["a"])
  useAppStore.getState().catalog.updateImage("a", { isRaw: true, processVersion: RAW_PROCESS_VERSION })
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  tileCache.clear()
  catalog.lut = async () => "new.cube"
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  getSnapshot().forEach(t => dismissToast(t.id))
  while (currentDialog()) settleDialog(false)
})

describe("LookTile", () => {
  it("shows a placeholder until its picture arrives, names the look and marks the applied one", () => {
    const { container, rerender } = render(
      <LookTile name="Warm" url={undefined} applied={false} onApply={() => {}} />
    )
    expect(container.querySelector("img") === null).toBe(true)
    expect(tile("Warm").getAttribute("aria-pressed")).toBe("false")
    rerender(<LookTile name="Warm" url="blob:x" applied onApply={() => {}} />)
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:x")
    expect(tile("Warm").getAttribute("aria-pressed")).toBe("true")
  })

  it("applies on tap, and swallows the click that ends a long press", async () => {
    const onApply = vi.fn<() => void>()
    const onLongPress = vi.fn<() => void>()
    render(<LookTile name="Warm" url="blob:x" applied={false} onApply={onApply} onLongPress={onLongPress} />)
    fireEvent.click(tile("Warm"))
    expect(onApply).toHaveBeenCalledTimes(1)
    await longPress(tile("Warm"))
    expect(onLongPress).toHaveBeenCalledTimes(1)
    fireEvent.click(tile("Warm"))
    expect(onApply).toHaveBeenCalledTimes(1)
    fireEvent.click(tile("Warm"))
    expect(onApply).toHaveBeenCalledTimes(2)
  })

  it("has no long press without a handler, and no context menu", async () => {
    const onApply = vi.fn<() => void>()
    render(<LookTile name="Warm" url="blob:x" applied={false} onApply={onApply} />)
    await longPress(tile("Warm"))
    fireEvent.click(tile("Warm"))
    expect(onApply).toHaveBeenCalledTimes(1)
    expect(fireEvent.contextMenu(tile("Warm"))).toBe(false) // default prevented
  })
})

describe("PresetGallery", () => {
  const folders = groupByFolder(BUILT_IN_PRESETS)

  it("offers an All chip and one chip per folder, with a rendered tile for every preset", async () => {
    render(<PresetsOfPhoto />)
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["All", ...folders.map(([f]) => f)])
    expect(screen.getByRole("group", { name: "Presets" }).querySelectorAll("button")).toHaveLength(
      BUILT_IN_PRESETS.length
    )
    await waitUntil(() => expect(document.querySelectorAll("img[src='blob:tile']").length).toBeGreaterThan(0))
  })

  it("a folder chip narrows the strip to that folder, and includes the user's own folder", () => {
    useAppStore.getState().catalog.addPreset(userPreset("u1", "Mine"))
    render(<PresetsOfPhoto />)
    const [folder, inFolder] = folders[0]
    fireEvent.click(screen.getByRole("tab", { name: folder }))
    expect(screen.getByRole("group", { name: "Presets" }).querySelectorAll("button")).toHaveLength(inFolder.length)
    fireEvent.click(screen.getByRole("tab", { name: "Mine" }))
    expect(
      within(screen.getByRole("group", { name: "Presets" }))
        .getAllByRole("button")
        .map(b => b.textContent)
    ).toEqual(["Mine u1"])
  })

  it("tapping a tile applies the preset as a history step and rings it until the photo changes again", async () => {
    render(<PresetsOfPhoto />)
    const first = BUILT_IN_PRESETS[0]
    fireEvent.click(tile(first.name))
    await settle()
    expect(labels().at(-1)).toBe(`Applied Preset "${first.name}"`)
    expect(tile(first.name).getAttribute("aria-pressed")).toBe("true")
    expect(tile(BUILT_IN_PRESETS[1].name).getAttribute("aria-pressed")).toBe("false")
    // Any later edit means the photo no longer looks like the preset.
    act(() => {
      ed().setAdjustment("contrast", 33)
      ed().commitHistory("Contrast")
    })
    await settle()
    expect(tile(first.name).getAttribute("aria-pressed")).toBe("false")
  })

  it("a long press on a user preset asks to delete it; built-in presets cannot be deleted that way", async () => {
    useAppStore.getState().catalog.addPreset(userPreset("u1", "Mine"))
    render(<PresetsOfPhoto />)
    await longPress(tile(BUILT_IN_PRESETS[0].name))
    expect(currentDialog() === null).toBe(true)
    await longPress(tile("Mine u1"))
    expect(currentDialog()?.title).toBe('Delete preset "Mine u1"?')
    settleDialog(true)
    await settle()
    expect(useAppStore.getState().catalog.presets).toHaveLength(0)
    expect(toasts()).toEqual(['info:Deleted preset "Mine u1"'])
    // The press did not also apply it.
    expect(labels()).toEqual([])
  })
})

describe("LutGallery", () => {
  const addLuts = (...names: string[]) => names.forEach(n => useAppStore.getState().catalog.addLut(n))

  it("renders nothing without an open photo", () => {
    ed().closeEditor()
    const { container } = render(<LutGallery />)
    expect(container.textContent).toBe("")
  })

  it("lists None, each LUT by name and an Import tile, and says so when none is imported", () => {
    const { rerender } = render(<LutGallery />)
    expect(screen.getByText("No LUT imported.")).toBeTruthy()
    expect(tile("None").getAttribute("aria-pressed")).toBe("true")
    expect(screen.queryByRole("slider") === null).toBe(true)
    addLuts("film.cube", "Teal.3DL")
    rerender(<LutGallery />)
    expect(screen.queryByText("No LUT imported.") === null).toBe(true)
    expect(screen.getByRole("group", { name: "LUT" }).textContent).toBe("NonefilmTealImport")
  })

  it("tapping a LUT applies it with an Intensity slider; None removes it again", () => {
    addLuts("film.cube")
    render(<LutGallery />)
    fireEvent.click(tile("film"))
    expect(ed().editSettings.lut).toMatchObject({ enabled: true, fileName: "film.cube" })
    expect(labels().at(-1)).toBe("LUT film.cube")
    expect(tile("film").getAttribute("aria-pressed")).toBe("true")
    expect(tile("None").getAttribute("aria-pressed")).toBe("false")
    expect(screen.getByRole("slider", { name: "Intensity" })).toBeTruthy()
    fireEvent.click(tile("None"))
    expect(ed().editSettings.lut.enabled).toBe(false)
    expect(labels().at(-1)).toBe("Removed LUT")
    expect(screen.queryByRole("slider") === null).toBe(true)
  })

  it("the Intensity slider edits the applied LUT and commits one history step on release", () => {
    addLuts("film.cube")
    ed().setAdjustment("lut.fileName", "film.cube")
    ed().setAdjustment("lut.enabled", true)
    render(<LutGallery />)
    const slider = screen.getByRole("slider", { name: "Intensity" })
    fireEvent.keyDown(slider, { key: "ArrowLeft" })
    return waitUntil(() => expect(ed().editSettings.lut.intensity).toBe(99)).then(() => {
      fireEvent.keyUp(slider, { key: "ArrowLeft" })
      expect(labels().at(-1)).toBe("LUT Intensity")
    })
  })

  it("Import opens the file picker; a picked LUT is imported and applied", async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {})
    const { container } = render(<LutGallery />)
    fireEvent.click(tile("Import"))
    expect(click).toHaveBeenCalledTimes(1)
    const input = container.querySelector<HTMLInputElement>("input[type=file]")!
    expect(input.accept).toBe(".cube,.3dl")
    fireEvent.change(input, { target: { files: [new File(["x"], "new.cube")] } })
    await settle()
    expect(ed().editSettings.lut).toMatchObject({ enabled: true, fileName: "new.cube" })
    expect(labels().at(-1)).toBe("LUT new.cube")
  })

  it("a LUT that cannot be read is reported and nothing is applied", async () => {
    catalog.lut = async () => {
      throw new Error("bad")
    }
    const { container } = render(<LutGallery />)
    fireEvent.change(container.querySelector("input[type=file]")!, {
      target: { files: [new File(["x"], "broken.cube")] }
    })
    await settle()
    expect(toasts()).toEqual(["error:Invalid LUT file:broken.cube could not be parsed as .cube or .3dl."])
    expect(ed().editSettings.lut.enabled).toBe(false)
  })

  it("a long press removes a LUT from the list after confirming, and clears it from the photo when applied", async () => {
    addLuts("film.cube", "other.cube")
    ed().setAdjustment("lut.fileName", "film.cube")
    ed().setAdjustment("lut.enabled", true)
    render(<LutGallery />)
    await longPress(tile("other"))
    expect(currentDialog()?.title).toBe(
      "Remove other.cube from your LUTs? Photos that already use it keep their look."
    )
    settleDialog(false)
    await settle()
    expect(useAppStore.getState().catalog.luts).toEqual(["film.cube", "other.cube"])
    await longPress(tile("other"))
    settleDialog(true)
    await settle()
    expect(useAppStore.getState().catalog.luts).toEqual(["film.cube"])
    expect(ed().editSettings.lut.enabled).toBe(true) // another LUT was removed: this one stays
    await longPress(tile("film"))
    settleDialog(true)
    await settle()
    expect(useAppStore.getState().catalog.luts).toEqual([])
    expect(ed().editSettings.lut.enabled).toBe(false)
    expect(labels().at(-1)).toBe("Removed LUT")
  })

  it("None has no long press", async () => {
    addLuts("film.cube")
    render(<LutGallery />)
    await longPress(tile("None"))
    expect(currentDialog() === null).toBe(true)
  })
})

describe("ProfileGallery", () => {
  it("renders nothing without an open photo", () => {
    ed().closeEditor()
    const { container } = render(<ProfileGallery />)
    expect(container.textContent).toBe("")
  })

  it("says profiles are for RAW photos only on another kind of photo", () => {
    useAppStore.getState().catalog.updateImage("a", { isRaw: false })
    render(<ProfileGallery />)
    expect(screen.getByText("Profiles apply to RAW photos only.")).toBeTruthy()
    expect(screen.queryByRole("group") === null).toBe(true)
  })

  it("shows a tile per camera profile with the current one marked, and an Amount slider", () => {
    render(<ProfileGallery />)
    expect(screen.getByRole("group", { name: "Profile" }).textContent).toBe("RONA ColorRONA NeutralLinear")
    expect(tile("RONA Color").getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("slider", { name: "Amount" })).toBeTruthy()
  })

  it("names the default profile as matched when the photo has a camera match", () => {
    const { editSettings } = photo()
    useAppStore.getState().catalog.updateImage("a", {
      editSettings: {
        ...editSettings,
        cameraProfile: { ...editSettings.cameraProfile, match: { make: "X" } as never }
      }
    })
    render(<ProfileGallery />)
    expect(tile("RONA Color, matched to camera")).toBeTruthy()
  })

  it("choosing another profile switches it as one labelled step; choosing the current one does nothing", () => {
    render(<ProfileGallery />)
    fireEvent.click(tile("RONA Color"))
    expect(labels()).toEqual([])
    fireEvent.click(tile("Linear"))
    expect(ed().editSettings.cameraProfile.id).toBe("linear")
    expect(labels()).toEqual(["Profile Linear"])
    expect(tile("Linear").getAttribute("aria-pressed")).toBe("true")
  })
})
