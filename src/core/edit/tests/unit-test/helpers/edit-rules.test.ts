/** The edit rules of the engine (ADR-0058): a record goes in, only the changed fields come out. */
import { describe, expect, it } from "bun:test"
import { makeImageRecord } from "../../../../../test/factories"
import { HISTORY_LIMIT } from "../../../constants/history.constants"
import { addMask, patchMask, removeMask, setMaskValue } from "../../../helpers/masks.helpers"
import { addSnapshot, removeSnapshot } from "../../../helpers/snapshots.helpers"
import { applyEdit, commit, jumpTo, resetState, revertEdit } from "../../../helpers/history.helpers"
import { panelForPath, setValue } from "../../../helpers/settings.helpers"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { createMask } from "../../../../entities/masks/services/factory.service"

const stamp = (n: number) => ({ id: `h${n}`, at: `2026-01-01T00:00:0${n}.000Z` })
const photo = () => makeImageRecord("a")
/** A camera look that passes validation. */
const LOOK = { curve: { contrast: 1.2, pivot: 0.4, white: 1.2 }, saturation: 1.05, sectors: [] }
const exposure = (value: number) => ({ ...createDefaultEditSettings(), exposure: value })

/** The photo after edits to each exposure in turn. */
const edited = (...values: number[]) =>
  values.reduce(
    (r, v, i) => ({ ...r, ...applyEdit(r, { editSettings: exposure(v) }, `E${v}`, stamp(i + 1)) }),
    photo()
  )

describe("commit", () => {
  it("records a copy of the settings and leaves the record it was given alone", () => {
    const record = photo()
    const patch = commit(record, "Crop", stamp(1))
    expect(patch).toEqual({ historyIndex: 0, history: [expect.objectContaining({ id: "h1", label: "Crop" })] })
    expect(patch.history[0].settings).toEqual(record.editSettings)
    expect(patch.history[0].settings).not.toBe(record.editSettings)
    expect(record.history).toEqual([])
  })

  it("drops the redo branch", () => {
    const record = edited(1, 2)
    const patch = commit({ ...record, historyIndex: 0 }, "New", stamp(3))
    expect(patch.history.map(h => h.label)).toEqual(["E1", "New"])
    expect(patch.historyIndex).toBe(1)
  })

  it("keeps the newest steps only", () => {
    const full = { ...photo(), history: Array.from({ length: HISTORY_LIMIT }, (_, i) => edited(i % 5).history[0]) }
    const patch = commit({ ...full, historyIndex: HISTORY_LIMIT - 1 }, "Newest", stamp(1))
    expect(patch.history).toHaveLength(HISTORY_LIMIT)
    expect(patch.history.at(-1)?.label).toBe("Newest")
  })

  it("records the state it is handed instead of the record's", () => {
    const patch = commit(photo(), "Slider", stamp(1), { editSettings: exposure(2), masks: [] })
    expect(patch.history[0].settings.exposure).toBe(2)
  })
})

describe("applyEdit", () => {
  it("changes the settings, marks the photo edited and records one step", () => {
    const patch = applyEdit(photo(), { editSettings: exposure(1) }, "Paste Settings", stamp(1))
    expect(patch).toMatchObject({ processed: true, editedAt: stamp(1).at, historyIndex: 0 })
    expect(patch.editSettings.exposure).toBe(1)
    expect(patch.history[0]).toMatchObject({ label: "Paste Settings", settings: { exposure: 1 } })
  })
})

describe("jumpTo", () => {
  it("restores a step, and the untouched photo before the first one", () => {
    const record = edited(1, 2)
    expect(jumpTo(record, 0, stamp(3).at)).toMatchObject({ historyIndex: 0, editSettings: { exposure: 1 } })
    expect(jumpTo(record, -1, stamp(3).at)).toMatchObject({
      historyIndex: -1,
      editSettings: { exposure: 0 },
      masks: []
    })
  })

  it("keeps the camera look of the photo: it is not an edit", () => {
    const record = edited(1)
    record.editSettings.cameraProfile = { ...record.editSettings.cameraProfile, match: LOOK }
    expect(jumpTo(record, -1, stamp(2).at)?.editSettings.cameraProfile.match).toEqual(LOOK)
  })

  it("refuses a step that does not exist", () => {
    expect(jumpTo(edited(1), 1, stamp(2).at)).toBeNull()
    expect(jumpTo(edited(1), -2, stamp(2).at)).toBeNull()
  })
})

describe("resetState", () => {
  it("gives the default settings and no masks, keeping the camera look", () => {
    const record = edited(1)
    record.editSettings.cameraProfile = { ...record.editSettings.cameraProfile, match: LOOK }
    const next = resetState(record)
    expect(next.masks).toEqual([])
    expect(next.editSettings.exposure).toBe(0)
    expect(next.editSettings.cameraProfile.match).toEqual(LOOK)
  })
})

describe("revertEdit", () => {
  const before = photo()
  const batch = { label: "Sync", at: stamp(1).at }
  const after = () => ({ ...before, ...applyEdit(before, { editSettings: exposure(1) }, batch.label, stamp(1)) })

  it("puts the photo back as it was before the batch", () => {
    expect(revertEdit(after(), before, batch)).toMatchObject({
      editSettings: { exposure: 0 },
      history: [],
      historyIndex: before.historyIndex,
      processed: before.processed,
      editedAt: before.editedAt
    })
  })

  it("leaves a photo edited since then alone", () => {
    const later = after()
    expect(revertEdit({ ...later, ...applyEdit(later, {}, "Mine", stamp(2)) }, before, batch)).toBeNull()
  })
})

describe("snapshots", () => {
  it("adds a copy of the current state and removes it by id", () => {
    const record = edited(1)
    const { snapshots } = addSnapshot(record, "Before B&W", stamp(2))
    expect(snapshots).toEqual([
      expect.objectContaining({
        id: "h2",
        name: "Before B&W",
        createdAt: stamp(2).at,
        settings: record.editSettings
      })
    ])
    expect(removeSnapshot({ ...record, snapshots }, "h2").snapshots).toEqual([])
  })
})

describe("masks", () => {
  const one = createMask("linear", [], "m1")

  it("adds up to the limit, patches and removes without touching the input", () => {
    const masks = addMask([], one, 1)!
    expect(masks).toEqual([one])
    expect(masks[0]).not.toBe(one)
    expect(addMask(masks, createMask("radial", masks, "m2"), 1)).toBeNull()
    expect(patchMask(masks, "m1", { name: "Sky" })?.[0].name).toBe("Sky")
    expect(patchMask(masks, "nope", { name: "Sky" })).toBeNull()
    expect(setMaskValue(masks, "m1", "exposure", 1.5)?.[0].adjustments.exposure).toBe(1.5)
    expect(removeMask(masks, "m1")).toEqual([])
    expect(masks[0].name).toBe(one.name)
  })
})

describe("setValue", () => {
  it("copies only what is on the path", () => {
    const settings = createDefaultEditSettings()
    const next = setValue(settings, "vignette.amount", -20)
    expect(next.vignette.amount).toBe(-20)
    expect(settings.vignette.amount).toBe(0)
    expect(next.toneCurve).toBe(settings.toneCurve)
  })

  it("changes nothing for a path that does not exist", () => {
    const settings = createDefaultEditSettings()
    expect(setValue(settings, "nope.amount", 1)).toBe(settings)
  })

  it("names the panel a path belongs to", () => {
    expect(panelForPath("vignette.amount")).toBe("effects")
    expect(panelForPath("nope")).toBeNull()
  })
})
