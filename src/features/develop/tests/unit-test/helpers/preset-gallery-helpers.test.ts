/** Preset list helpers: folders, deleting a user preset after a confirmation, and applying a LUT as one undo step. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { useAppStore } from "@/app/stores"
import type { Preset } from "@/core/entities/preset"
import { currentDialog, settleDialog } from "@/shared/components/ui/services/confirm-dialog.service"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"
import { resetStore } from "../../../../../test/store-test-utils"
import { useEditorStore } from "../../../stores"
import { applyLut, confirmDeletePreset, groupByFolder } from "../../../components/presets/helpers"

const preset = (id: string, folder?: string): Preset => ({
  id,
  name: `Preset ${id}`,
  folder: folder as string,
  category: "user",
  createdAt: "2026-01-01T00:00:00.000Z",
  panels: ["light"],
  settings: {}
})

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useEditorStore.getState().openInEditor("a")
})
afterEach(() => {
  getSnapshot().forEach(t => dismissToast(t.id))
  while (currentDialog()) settleDialog(false)
})

describe("groupByFolder", () => {
  it("groups in first-seen order and names the folderless ones Uncategorized", () => {
    const groups = groupByFolder([
      preset("1", "B"),
      preset("2"),
      preset("3", "B"),
      preset("4", "A"),
      preset("5", "")
    ])
    expect(groups.map(([folder, list]) => [folder, list.map(p => p.id)])).toEqual([
      ["B", ["1", "3"]],
      ["Uncategorized", ["2", "5"]],
      ["A", ["4"]]
    ])
  })
})

describe("confirmDeletePreset", () => {
  const t = (key: string, vars?: Record<string, unknown>) => `${key}:${vars?.name ?? ""}`

  it("deletes the preset and says so once the question is answered yes", async () => {
    useAppStore.getState().catalog.addPreset(preset("1", "Mine"))
    const done = confirmDeletePreset(preset("1"), t as never)
    expect(currentDialog()).toMatchObject({
      title: "presets.presets-panel.confirm-delete:Preset 1",
      destructive: true
    })
    settleDialog(true)
    await done
    expect(useAppStore.getState().catalog.presets).toHaveLength(0)
    expect(getSnapshot().map(x => x.title)).toEqual(["presets.presets-panel.preset-deleted:Preset 1"])
  })

  it("keeps the preset when the question is declined", async () => {
    useAppStore.getState().catalog.addPreset(preset("1", "Mine"))
    const done = confirmDeletePreset(preset("1"), t as never)
    settleDialog(false)
    await done
    expect(useAppStore.getState().catalog.presets).toHaveLength(1)
    expect(getSnapshot()).toHaveLength(0)
  })
})

describe("applyLut", () => {
  const photo = () => useAppStore.getState().catalog.images.find(i => i.id === "a")!

  it("switches a LUT on as one labelled history step and off again", () => {
    applyLut("film.cube")
    expect(useEditorStore.getState().editSettings.lut).toMatchObject({ enabled: true, fileName: "film.cube" })
    expect(photo().history.map(h => h.label)).toEqual(["LUT film.cube"])
    applyLut(null)
    expect(useEditorStore.getState().editSettings.lut).toMatchObject({ enabled: false, fileName: null })
    expect(photo().history.map(h => h.label)).toEqual(["LUT film.cube", "Removed LUT"])
  })
})
