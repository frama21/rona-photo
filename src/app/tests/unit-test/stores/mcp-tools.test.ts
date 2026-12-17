/** The MCP tools in the tab (ADR-0047): every tool goes through the store, params are checked again, undo only takes back the agent's batch. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"
import { on } from "@/shared/events"
import { toolFor } from "../../../services/mcp-bridge"
import type { McpToolContext } from "../../../services/mcp-bridge/types"

const plan = vi.fn()
const run = vi.fn()
await mockModule("@/features/export", () => ({
  planBridgeExport: (...a: unknown[]) => plan(...a),
  runBridgeExport: (...a: unknown[]) => run(...a)
}))

const progress = vi.fn()
const ctx: McpToolContext = { progress }
/** Calls a tool and returns its data (or the error it threw). */
async function call(method: string, params: Record<string, unknown> = {}) {
  try {
    return {
      data: (await toolFor(method)!(params, ctx)).data,
      error: null as { code: string; message: string } | null
    }
  } catch (e) {
    return { data: null, error: e as { code: string; message: string } }
  }
}
const img = (id: string) => useAppStore.getState().catalog.images.find(i => i.id === id)!

beforeEach(() => {
  resetStore(["a", "b", "c"])
  plan.mockReset()
  run.mockReset()
  progress.mockReset()
})

describe("reads", () => {
  it("get_status works without a project; the others say NO_PROJECT", async () => {
    useAppStore.getState().catalog.closeProject()
    expect((await call("get_status")).data).toMatchObject({ app: "rona-photo", project: null })
    for (const m of ["list_photos", "list_presets"]) expect((await call(m)).error?.code, m).toBe("NO_PROJECT")
  })

  it("get_status names the open project", async () => {
    expect((await call("get_status")).data).toMatchObject({
      project: { id: "p1", name: "Test", photos: 3, mode: "opfs" }
    })
  })

  it("lists, filters and pages", async () => {
    useAppStore.getState().catalog.setRating(["a", "b"], 4)
    useAppStore.getState().catalog.setFlag(["a"], "pick")
    expect((await call("list_photos", { min_rating: 4 })).data).toMatchObject({ total: 2 })
    const flagged = (await call("list_photos", { flag: "pick" })).data as { photos: Array<{ id: string }> }
    expect(flagged.photos.map(p => p.id)).toEqual(["a"])
    const page = (await call("list_photos", { limit: 1, offset: 2 })).data as { total: number; photos: unknown[] }
    expect([page.total, page.photos.length]).toEqual([3, 1])
    expect((await call("list_photos", { limit: 0 })).error?.code).toBe("INVALID")
  })

  it("get_photo shows only what was adjusted", async () => {
    await call("set_adjustments", { photos: ["a"], settings: { exposure: 1 } })
    const r = (await call("get_photo", { photo: "a.jpg" })).data as {
      adjustments: object
      has_edits: boolean
      history: string[]
    }
    expect(r.has_edits).toBe(true)
    expect(Object.keys(r.adjustments)).toEqual(["exposure"])
    expect(r.history).toEqual(["Adjusted (AI agent)"])
    expect((await call("get_photo", { photo: "zzz" })).error?.code).toBe("NOT_FOUND")
  })
})

describe("marks", () => {
  it("sets rating, label, flag and keywords through the store", async () => {
    const r = await call("set_marks", {
      photos: ["a", "b.jpg", "nope"],
      rating: 5,
      label: "red",
      flag: "pick",
      add_keywords: ["x"]
    })
    expect(r.data).toMatchObject({ changed: 2, unknown: 1 })
    expect(img("a")).toMatchObject({ rating: 5, colorLabel: "red", flag: "pick", keywords: ["x"] })
    expect(img("c").rating).toBe(0)
    await call("set_marks", { photos: ["a"], remove_keywords: ["x"] })
    expect(img("a").keywords).toEqual([])
  })

  it("dry_run changes nothing; unknown photos and bad params fail", async () => {
    expect((await call("set_marks", { photos: ["a"], rating: 5, dry_run: true })).data).toMatchObject({
      dry_run: true
    })
    expect(img("a").rating).toBe(0)
    expect((await call("set_marks", { photos: ["zzz"], rating: 5 })).error?.code).toBe("NOT_FOUND")
    expect((await call("set_marks", { photos: ["a"] })).error?.code).toBe("INVALID")
  })

  it("is BUSY while an import or export dialog is open or a job runs", async () => {
    useAppStore.getState().ui.setExportDialogOpen(true)
    expect((await call("set_marks", { photos: ["a"], rating: 5 })).error?.code).toBe("BUSY")
    expect((await call("list_photos")).error).toBeNull() // reading never waits
    useAppStore.getState().ui.setExportDialogOpen(false)
    useAppStore.getState().status.startOperation("refresh-1", "Applying sync")
    expect((await call("set_marks", { photos: ["a"], rating: 5 })).error).toBeNull() // the app's own follow-up is not a job
    useAppStore.getState().status.completeOperation("refresh-1")
    useAppStore.getState().status.startOperation("import-1", "Importing")
    useAppStore.getState().status.markCancellable("import-1")
    expect((await call("set_marks", { photos: ["a"], rating: 5 })).error?.code).toBe("BUSY")
    useAppStore.getState().status.completeOperation("import-1")
    const release = on("adjusting", () => true) // the user is dragging a slider in Develop
    expect((await call("set_adjustments", { photos: ["a"], settings: { exposure: 1 } })).error?.code).toBe("BUSY")
    release()
    useAppStore.getState().ui.setSettingsOpen(true) // Settings only shows things
    expect((await call("set_marks", { photos: ["a"], rating: 5 })).error).toBeNull()
  })
})

describe("edits", () => {
  it("applies a preset by name into history, and undo takes it back", async () => {
    const presets = (await call("list_presets")).data as { presets: Array<{ name: string }> }
    expect(presets.presets.map(p => p.name)).toContain("Warm Sunset")
    const r = await call("apply_preset", { photos: ["a", "b"], preset: "warm sunset" })
    expect(r.data).toMatchObject({ applied: 2, preset: "Warm Sunset" })
    expect(img("a").editSettings.contrast).toBe(12)
    expect(img("a").history.at(-1)?.label).toBe('Applied Preset "Warm Sunset" (AI agent)')
    expect(img("c").editSettings.contrast).toBe(0)
    expect((await call("undo")).data).toMatchObject({ photos: 2 })
    expect(img("a").editSettings.contrast).toBe(0)
    expect(img("a").history).toEqual([])
    expect((await call("undo")).error?.code).toBe("NOT_FOUND")
    expect((await call("apply_preset", { photos: ["a"], preset: "nope" })).error?.code).toBe("NOT_FOUND")
  })

  it("dry runs of apply_preset and set_adjustments say what they would touch and change nothing", async () => {
    expect(
      (await call("apply_preset", { photos: ["a", "b"], preset: "Warm Sunset", dry_run: true })).data
    ).toMatchObject({
      dry_run: true,
      preset: "Warm Sunset",
      photos: 2,
      paths: ["a.jpg", "b.jpg"]
    })
    expect(
      (await call("set_adjustments", { photos: ["a"], settings: { exposure: 1 }, dry_run: true })).data
    ).toMatchObject({
      dry_run: true,
      photos: 1,
      keys: ["exposure"],
      paths: ["a.jpg"]
    })
    expect([img("a").editSettings.exposure, img("a").editSettings.contrast, img("a").history]).toEqual([0, 0, []])
  })

  it("clamps adjustments, merges nested ones and keeps the rest", async () => {
    await call("set_adjustments", { photos: ["a"], settings: { exposure: 99, vignette: { amount: -20 } } })
    const s = img("a").editSettings
    expect(s.exposure).toBe(5)
    expect(s.vignette).toEqual({ ...createDefaultEditSettings().vignette, amount: -20 })
    await call("set_adjustments", { photos: ["a"], settings: { vignette: { feather: 10 } } })
    expect(img("a").editSettings.vignette).toMatchObject({ amount: -20, feather: 10 })
  })

  it("rejects unknown keys, wrong types and fields that need the app", async () => {
    for (const settings of [
      { nope: 1 },
      { exposure: "high" },
      { exposure: Number.NaN },
      { vignette: 3 },
      { vignette: { nope: 1 } },
      { __proto__: { x: 1 }, constructor: 1 }
    ]) {
      const r = await call("set_adjustments", { photos: ["a"], settings })
      expect(r.error?.code, JSON.stringify(settings)).toBe("INVALID")
    }
    expect(img("a").history).toEqual([])
  })

  it("reset_edits returns to the untouched look, with a dry run first", async () => {
    await call("set_adjustments", { photos: ["a", "b"], settings: { exposure: 1 } })
    expect((await call("reset_edits", { photos: ["a", "b", "c"], dry_run: true })).data).toMatchObject({
      with_edits: 2
    })
    expect(img("a").editSettings.exposure).toBe(1)
    await call("reset_edits", { photos: ["a"] })
    expect(img("a").editSettings.exposure).toBe(0)
    expect(img("a").history.at(-1)?.label).toBe("Reset All (AI agent)")
    expect(img("b").editSettings.exposure).toBe(1)
  })

  it("undo leaves a photo the user edited after the AI agent and says so", async () => {
    await call("set_adjustments", { photos: ["a", "b"], settings: { exposure: 1 } })
    const a = img("a")
    useAppStore.getState().catalog.updateImage("a", {
      editSettings: { ...a.editSettings, contrast: 20 },
      editedAt: "2099-01-01T00:00:00.000Z"
    })
    expect((await call("undo")).data).toMatchObject({ photos: 1, skipped: 1 })
    expect(img("a").editSettings).toMatchObject({ exposure: 1, contrast: 20 })
    expect(img("b").editSettings.exposure).toBe(0)
  })

  it("undo only takes back what the AI agent did", async () => {
    await call("set_adjustments", { photos: ["a"], settings: { exposure: 1 } })
    useAppStore.getState().catalog.syncSettings("a", ["b"]) // the user's own batch afterwards
    expect((await call("undo")).error?.code).toBe("NOT_FOUND")
  })
})

describe("export", () => {
  const params = { photos: ["a"], target: "folder", folder: "out" }

  it("dry run plans without exporting", async () => {
    plan.mockResolvedValue({ files: [{ imageId: "a", path: "out/a.jpg", exists: true }], folder: "out" })
    const r = await call("export_photos", { ...params, dry_run: true })
    expect(r.data).toMatchObject({ dry_run: true, overwrites: ["out/a.jpg"] })
    expect(run).not.toHaveBeenCalled()
  })

  it("will not replace a file unless the server confirmed it", async () => {
    plan.mockResolvedValue({ files: [{ imageId: "a", path: "out/a.jpg", exists: true }], folder: "out" })
    expect((await call("export_photos", params)).error?.code).toBe("DENIED")
    run.mockResolvedValue({ exported: 1, failed: [], cancelled: false, files: ["out/a.jpg"] })
    expect((await call("export_photos", { ...params, allow_overwrite: true })).data).toMatchObject({ exported: 1 })
  })

  it("follows the export's progress and reports failures", async () => {
    plan.mockResolvedValue({ files: [{ imageId: "a", path: "a-edit.jpg", exists: false }], folder: "" })
    run.mockImplementation(async () => {
      useAppStore.getState().status.startOperation("export-1", "Photo 1 of 1")
      useAppStore.getState().status.updateOperation("export-1", 50, "Photo 1 of 1 - 5s left")
      return { exported: 0, failed: [{ path: "a-edit.jpg", reason: "write" }], cancelled: false, files: [] }
    })
    const r = await call("export_photos", { photos: ["a"] })
    expect(r.data).toMatchObject({ exported: 0, failed: [{ path: "a-edit.jpg" }] })
    expect(progress).toHaveBeenCalledWith(0.5, "Photo 1 of 1 - 5s left")
  })

  it("turns a failure while exporting into a tool error", async () => {
    plan.mockResolvedValue({ files: [{ imageId: "a", path: "a-edit.jpg", exists: false }], folder: "" })
    run.mockRejectedValue(Object.assign(new Error("disk full"), { code: "FAILED" }))
    expect((await call("export_photos", { photos: ["a"] })).error).toMatchObject({
      code: "FAILED",
      message: "disk full"
    })
  })

  it("passes the export module's own errors on", async () => {
    plan.mockRejectedValue(Object.assign(new Error("needs a folder project"), { code: "INVALID" }))
    expect((await call("export_photos", { photos: ["a"] })).error).toMatchObject({
      code: "INVALID",
      message: "needs a folder project"
    })
    plan.mockRejectedValue(new Error("boom"))
    expect((await call("export_photos", { photos: ["a"] })).error?.code).toBe("FAILED")
  })

  it("is BUSY with the export dialog open", async () => {
    plan.mockResolvedValue({ files: [], folder: "" })
    useAppStore.getState().ui.setExportDialogOpen(true)
    expect((await call("export_photos", { photos: ["a"] })).error?.code).toBe("BUSY")
  })
})

it("knows no tool it was not given", () => {
  expect(toolFor("rm_rf")).toBeUndefined()
  expect(toolFor("constructor")).toBeUndefined()
  expect(toolFor("__proto__")).toBeUndefined()
})
