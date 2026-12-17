/** Editor store behaviour of v1.3.0 (SRS-BL-005/006/007, SRS-CON-007/008). */
import { describe, it, expect, beforeEach, afterEach, vi } from "bun:test"
import { resetStore } from "../../../../../test/store-test-utils"
import { useEditorStore } from "../../../stores"
import { HISTORY_LIMIT, MAX_MASKS_PER_IMAGE } from "@/app/config"

let store: ReturnType<typeof resetStore>
const ed = () => useEditorStore.getState()
const rec = (id = "a") => store.getState().catalog.images.find(i => i.id === id)!
/** One slider gesture: live edit(s) then a single commit, as the UI does on release. */
const edit = (path: string, value: unknown, label = "Edit") => {
  ed().setAdjustment(path, value)
  ed().commitHistory(label)
}

beforeEach(() => {
  vi.useFakeTimers()
  store = resetStore(["a", "b", "c"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
})
afterEach(() => vi.useRealTimers())

describe("opening and live edits", () => {
  it("openInEditor loads a copy of the record and resets view state", () => {
    expect(ed().editingImageId).toBe("a")
    expect(ed().zoom).toBe(0)
    expect(ed().editSettings).toEqual(rec().editSettings)
    expect(ed().editSettings).not.toBe(rec().editSettings)
  })

  it("openInEditor ignores an unknown image", () => {
    ed().openInEditor("nope")
    expect(ed().editingImageId).toBe("a")
  })

  it("setAdjustment writes a dot-path, mirrors into the record and bumps renderVersion once", () => {
    const v = ed().renderVersion
    ed().setAdjustment("vignette.amount", -40)
    expect(ed().editSettings.vignette.amount).toBe(-40)
    expect(rec().editSettings.vignette.amount).toBe(-40)
    expect(rec().processed).toBe(true)
    expect(ed().renderVersion).toBe(v + 1)
  })

  it("setAdjustment ignores a path whose parent does not exist", () => {
    ed().setAdjustment("nope.deeper", 1)
    expect(ed().editSettings).not.toHaveProperty("nope")
  })
})

describe("history (FR-HIS-001…004)", () => {
  it("one commit = one labelled entry; live edits alone add none", () => {
    ed().setAdjustment("exposure", 0.5)
    ed().setAdjustment("exposure", 0.7)
    expect(rec().history).toHaveLength(0)
    ed().commitHistory("Exposure")
    expect(rec().history.map(h => h.label)).toEqual(["Exposure"])
    expect(rec().history[0].settings.exposure).toBe(0.7)
    expect(rec().historyIndex).toBe(0)
  })

  it("undo/redo walk the stack and undo past the first entry restores defaults", () => {
    edit("exposure", 1, "E1")
    edit("exposure", 2, "E2")
    ed().undo()
    expect(ed().editSettings.exposure).toBe(1)
    ed().undo()
    expect(ed().editSettings.exposure).toBe(0)
    expect(rec().historyIndex).toBe(-1)
    ed().undo()
    expect(rec().historyIndex).toBe(-1)
    ed().redo()
    ed().redo()
    expect(ed().editSettings.exposure).toBe(2)
    ed().redo()
    expect(rec().historyIndex).toBe(1)
  })

  it("a new commit after undo drops the redo branch", () => {
    edit("exposure", 1, "E1")
    edit("exposure", 2, "E2")
    ed().undo()
    edit("contrast", 9, "C")
    expect(rec().history.map(h => h.label)).toEqual(["E1", "C"])
  })

  it("jumpToHistory jumps to an entry or -1; out of range is ignored", () => {
    edit("exposure", 1, "E1")
    edit("exposure", 2, "E2")
    ed().jumpToHistory(0)
    expect(ed().editSettings.exposure).toBe(1)
    ed().jumpToHistory(-1)
    expect(ed().editSettings.exposure).toBe(0)
    ed().jumpToHistory(9)
    ed().jumpToHistory(-2)
    expect(rec().historyIndex).toBe(-1)
  })

  it(`is capped at ${HISTORY_LIMIT} entries, keeping the newest`, () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) edit("exposure", (i % 9) / 10, `E${i}`)
    expect(rec().history).toHaveLength(HISTORY_LIMIT)
    expect(rec().history.at(-1)!.label).toBe(`E${HISTORY_LIMIT + 4}`)
    expect(rec().historyIndex).toBe(HISTORY_LIMIT - 1)
  })
})

describe("snapshots, resets, presets, auto", () => {
  it("createSnapshot stores the current state; restoreSnapshot restores it as a history entry", () => {
    edit("exposure", 1.2, "E")
    ed().createSnapshot("Warm")
    edit("exposure", -1, "E2")
    const id = rec().snapshots[0].id
    ed().restoreSnapshot(id)
    expect(ed().editSettings.exposure).toBe(1.2)
    expect(rec().history.at(-1)!.label).toBe('Restored snapshot "Warm"')
    ed().deleteSnapshot(id)
    expect(rec().snapshots).toEqual([])
    ed().restoreSnapshot("gone")
  })

  it("resetAllSettings clears settings and masks with a history entry", () => {
    edit("exposure", 1, "E")
    ed().addMask("radial")
    ed().resetAllSettings()
    expect(ed().editSettings.exposure).toBe(0)
    expect(ed().masks).toEqual([])
    expect(rec().history.at(-1)!.label).toBe("Reset All")
  })

  it("resetPanelSettings resets only that panel", () => {
    edit("exposure", 1, "E")
    edit("temp", 7000, "T")
    ed().resetPanelSettings("light")
    expect(ed().editSettings.exposure).toBe(0)
    expect(ed().editSettings.temp).toBe(7000)
    expect(rec().history.at(-1)!.label).toMatch(/^Reset /)
  })

  it("applyPresetToCurrent applies a project preset and records it; unknown ids do nothing", () => {
    store.getState().catalog.addPreset({
      id: "pp",
      name: "Punchy",
      folder: "",
      category: "user",
      createdAt: "",
      panels: ["light"],
      settings: { contrast: 25 }
    })
    ed().applyPresetToCurrent("pp")
    expect(ed().editSettings.contrast).toBe(25)
    expect(rec().history.at(-1)!.label).toBe('Applied Preset "Punchy"')
    const n = rec().history.length
    ed().applyPresetToCurrent("nope")
    expect(rec().history).toHaveLength(n)
  })

  it("applyAutoEnhance merges a partial and records one 'Auto Enhance' entry", () => {
    ed().applyAutoEnhance({ exposure: 0.4, highlights: -20 })
    expect(ed().editSettings).toMatchObject({ exposure: 0.4, highlights: -20 })
    expect(rec().history.at(-1)!.label).toBe("Auto Enhance")
  })
})

describe("masks", () => {
  it(`adds up to ${MAX_MASKS_PER_IMAGE} masks, activates the new one and commits history`, () => {
    for (let i = 0; i < MAX_MASKS_PER_IMAGE + 2; i++) ed().addMask("linear")
    expect(ed().masks).toHaveLength(MAX_MASKS_PER_IMAGE)
    expect(ed().activeMaskId).toBe(ed().masks.at(-1)!.id)
    expect(ed().activeTool).toBe("linear")
    expect(rec().history).toHaveLength(MAX_MASKS_PER_IMAGE)
  })

  it("update / adjust / delete / clear keep the record in sync", () => {
    ed().addMask("radial")
    const id = ed().masks[0].id
    ed().updateMask(id, { invert: true, density: 60 })
    ed().setMaskAdjustment(id, "exposure", 1.1)
    expect(rec().masks[0]).toMatchObject({ invert: true, density: 60 })
    expect(rec().masks[0].adjustments.exposure).toBe(1.1)
    ed().deleteMask(id)
    expect(ed().masks).toEqual([])
    expect(ed().activeMaskId).toBeNull()
    ed().addMask("brush")
    ed().clearMasks()
    expect(rec().masks).toEqual([])
  })

  it("selects the mask being edited, and none", () => {
    ed().addMask("radial")
    ed().addMask("linear")
    const [first, second] = ed().masks
    expect(ed().activeMaskId).toBe(second.id)
    ed().setActiveMask(first.id)
    expect(ed().activeMaskId).toBe(first.id)
    ed().setActiveMask(null)
    expect(ed().activeMaskId).toBeNull()
  })

  it("addMaskObject respects the limit", () => {
    for (let i = 0; i < MAX_MASKS_PER_IMAGE; i++) ed().addMask("linear")
    ed().addMaskObject({ ...ed().masks[0], id: "extra" })
    expect(ed().masks.some(m => m.id === "extra")).toBe(false)
  })
})

describe("view state", () => {
  it("zoom 0 means fit and other values clamp to the allowed range", () => {
    ed().setZoom(0)
    expect(ed().zoom).toBe(0)
    ed().setZoom(999)
    expect(ed().zoom).toBe(16)
    ed().setZoom(0.001)
    expect(ed().zoom).toBe(0.05)
  })

  it("tool, brush, overlay and before/after setters", () => {
    ed().setActiveTool("crop")
    ed().setBrushSettings({ size: 120 })
    ed().setShowMaskOverlay(false)
    ed().setBeforeAfter(true)
    ed().closeEditor()
    expect([
      ed().brushSettings.size,
      ed().showMaskOverlay,
      ed().beforeAfter,
      ed().editingImageId,
      ed().activeTool
    ]).toEqual([120, false, true, null, "none"])
  })
})

describe("view state — pan, viewport and the overlay while dragging", () => {
  it("keeps the pan and the visible viewport it is given", () => {
    ed().setPan({ x: 40, y: -12 })
    ed().setViewport({ cx: 0.25, cy: 0.75, w: 0.5, h: 0.5 })
    expect([ed().pan, ed().viewport]).toEqual([
      { x: 40, y: -12 },
      { cx: 0.25, cy: 0.75, w: 0.5, h: 0.5 }
    ])
  })

  it("hides the mask overlay on request and shows it again", () => {
    expect(ed().suppressMaskOverlay).toBe(false)
    ed().setSuppressMaskOverlay(true)
    expect(ed().suppressMaskOverlay).toBe(true)
    ed().setSuppressMaskOverlay(false)
    expect(ed().suppressMaskOverlay).toBe(false)
  })
})

describe("Auto-Sync (FR-PRE-003, SRS-CON-007)", () => {
  beforeEach(() => {
    store.getState().catalog.selectAll(["a", "b"])
    store.getState().ui.setAutoSync(true)
  })

  it("a commit copies only the panels touched since the last commit to the other selected photos", () => {
    ed().setAdjustment("exposure", 0.8)
    ed().commitHistory("Exposure")
    expect(rec("b").editSettings.exposure).toBe(0.8)
    expect(rec("b").editSettings.temp).toBe(rec("a").editSettings.temp)
    expect(rec("c").editSettings.exposure).toBe(0)
  })

  it("never re-crops the rest of the selection", () => {
    ed().setAdjustment("crop.enabled", true)
    ed().commitHistory("Crop")
    expect(rec("b").editSettings.crop.enabled).toBe(false)
  })

  it("does nothing when Auto-Sync is off or nothing else is selected", () => {
    store.getState().ui.setAutoSync(false)
    edit("exposure", 0.5)
    expect(rec("b").editSettings.exposure).toBe(0)
    store.getState().ui.setAutoSync(true)
    store.getState().catalog.selectImage("a")
    edit("exposure", 0.9)
    expect(rec("b").editSettings.exposure).toBe(0)
  })

  it("a pathless edit (auto enhance) syncs the whole default set", () => {
    ed().applyAutoEnhance({ exposure: 0.3, shadows: 20 })
    expect(rec("b").editSettings).toMatchObject({ exposure: 0.3, shadows: 20 })
  })
})

describe("photo match (ADR-0032)", () => {
  const match = {
    curve: { contrast: 1.2, pivot: 0.6, white: 1.2 },
    saturation: 1.05,
    sectors: [{ center: 120, width: 40, hueShift: 3, saturation: 1.1 }]
  }
  const look = { match, monochrome: false }

  it("is recorded without being an edit: no history step, not processed, no edit date", () => {
    ed().applyPhotoMatch("a", look)
    expect(ed().editSettings.cameraProfile.match).toEqual(match)
    expect(rec().editSettings.cameraProfile.match).toEqual(match)
    expect(rec().photoMatchVersion).toBe(1)
    expect(rec().history).toHaveLength(0)
    expect(rec().processed).toBe(false)
    expect(rec().editedAt).toBeUndefined()
  })

  it("records that a fit found nothing, so it is not tried again", () => {
    ed().applyPhotoMatch("a", null)
    expect(rec().photoMatchVersion).toBe(1)
    expect(ed().editSettings.cameraProfile.match).toBeUndefined()
  })

  it("ignores a photo that is no longer the one being edited", () => {
    ed().applyPhotoMatch("b", look)
    expect(rec("b").photoMatchVersion).toBeUndefined()
    expect(ed().editSettings.cameraProfile.match).toBeUndefined()
  })

  it("gives the edits made before it the same look, and undoing everything keeps it", () => {
    edit("exposure", 0.5, "Exposure")
    ed().applyPhotoMatch("a", look)
    expect(rec().history[0].settings.cameraProfile.match).toEqual(match)
    ed().jumpToHistory(-1)
    expect(ed().editSettings.exposure).toBe(0)
    expect(ed().editSettings.cameraProfile.match).toEqual(match)
  })

  it("leaves a history step that chose another profile alone", () => {
    edit("cameraProfile.id", "rona-neutral", "Profile")
    ed().applyPhotoMatch("a", look)
    expect(rec().history[0].settings.cameraProfile.match).toBeUndefined()
  })

  it("follows a black-and-white camera preview as one step the user can undo back to colour", () => {
    ed().applyPhotoMatch("a", { match, monochrome: true })
    expect(ed().editSettings.monochrome).toBe(true)
    expect(rec().editSettings.monochrome).toBe(true)
    expect(rec().history.map(h => h.label)).toEqual(["Monochrome (from camera)"])
    expect(rec().history[0].settings.cameraProfile.match).toEqual(match)
    expect(rec().processed).toBe(true)
    ed().undo()
    expect(ed().editSettings.monochrome).toBe(false)
    expect(ed().editSettings.cameraProfile.match).toEqual(match)
  })

  it("keeps the camera look through Reset Light, Reset All, undo and a snapshot taken before it", () => {
    ed().createSnapshot("Before the match")
    ed().applyPhotoMatch("a", look)
    edit("exposure", 0.5, "Exposure")
    ed().resetPanelSettings("light")
    expect(ed().editSettings.exposure).toBe(0)
    expect(ed().editSettings.cameraProfile).toEqual({ id: "rona-color", amount: 100, match })
    expect(rec().editSettings.cameraProfile.match).toEqual(match)
    ed().undo()
    expect(ed().editSettings.cameraProfile.match).toEqual(match)
    ed().resetAllSettings()
    expect(rec().editSettings.cameraProfile.match).toEqual(match)
    ed().restoreSnapshot(rec().snapshots[0].id)
    expect(ed().editSettings.cameraProfile.match).toEqual(match)
  })

  it("is applied once: a second fit (Develop after the warm-up) changes nothing", () => {
    ed().applyPhotoMatch("a", { match: null, monochrome: true })
    ed().applyPhotoMatch("a", { match, monochrome: true })
    expect(rec().history).toHaveLength(1)
    expect(ed().editSettings.cameraProfile.match).toBeUndefined()
  })

  it("fits once more a photo tried by an earlier version, without forcing black and white back on", () => {
    ed().applyPhotoMatch("a", { match: null, monochrome: true })
    ed().undo() // the user took it back to colour
    store.setState(a => {
      a.catalog.images.find(i => i.id === "a")!.photoMatchVersion = 0 // as a record from before the fix
    })
    ed().applyPhotoMatch("a", { match, monochrome: true })
    expect(rec().photoMatchVersion).toBe(1)
    expect(ed().editSettings.cameraProfile.match).toEqual(match)
    expect(ed().editSettings.monochrome).toBe(false)
    expect(rec().history.filter(h => h.label === "Monochrome (from camera)")).toHaveLength(1)
  })
})
