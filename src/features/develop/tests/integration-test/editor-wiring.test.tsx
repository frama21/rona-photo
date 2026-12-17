/** Develop's editor follows the catalog through the active photo and the app events (ADR-0021). */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { cleanup, renderHook } from "@testing-library/react"
import { act } from "react"
import { resetStore } from "../../../../test/store-test-utils"
import { emit, request } from "@/shared/events"
import { useEditorStore } from "../../stores"
import { useDevelopShortcuts, useEditorEvents, useFollowActiveImage } from "../../hooks"

let store: ReturnType<typeof resetStore>
const ed = () => useEditorStore.getState()

beforeEach(() => {
  store = resetStore(["a", "b", "c"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
})
afterEach(cleanup)

describe("useFollowActiveImage", () => {
  it("opens the active photo on mount, resetting the view, and follows later changes", () => {
    ed().openInEditor("a")
    ed().setZoom(2)
    renderHook(() => useFollowActiveImage())
    expect(ed().editingImageId).toBe("a")
    expect(ed().zoom).toBe(0)
    act(() => store.getState().catalog.selectImage("c"))
    expect(ed().editingImageId).toBe("c")
  })

  it("reopens the active photo when the edited one is removed", () => {
    renderHook(() => {
      useFollowActiveImage()
      useEditorEvents()
    })
    expect(ed().editingImageId).toBe("a")
    act(() => store.getState().catalog.removeImages(["a"]))
    expect(ed().editingImageId).toBe("b")
  })
})

describe("useEditorEvents", () => {
  it("reloads the edited photo's settings when it changes elsewhere, and ignores other photos", () => {
    renderHook(() => useEditorEvents())
    ed().openInEditor("b")
    const v = ed().renderVersion
    store.getState().catalog.updateImage("b", {
      editSettings: { ...store.getState().catalog.images[1].editSettings, exposure: 1.5 }
    })
    emit("images-changed", { ids: ["c"] })
    expect(ed().editSettings.exposure).toBe(0)
    emit("images-changed", { ids: ["b"] })
    expect(ed().editSettings.exposure).toBe(1.5)
    expect(ed().renderVersion).toBe(v + 1)
  })

  it("reloads the masks too, so the next edit cannot bring back masks an MCP reset removed", () => {
    renderHook(() => useEditorEvents())
    ed().openInEditor("b")
    ed().addMask("radial")
    const { catalog } = store.getState()
    catalog.editBatch(["b"], "Reset All (AI agent)", img => ({ settings: img.editSettings, masks: [] }))
    expect(ed().masks).toEqual([])
    expect(ed().activeMaskId).toBeNull()
    ed().setAdjustment("exposure", 1)
    expect(store.getState().catalog.images[1].masks).toEqual([])
  })

  it("keeps the selected mask when the change left it in place", () => {
    renderHook(() => useEditorEvents())
    ed().openInEditor("b")
    ed().addMask("radial")
    const active = ed().activeMaskId
    store.getState().catalog.editBatch(["b"], "Adjusted (AI agent)", img => ({ settings: img.editSettings }))
    expect(ed().activeMaskId).toBe(active)
  })

  it("real catalog sync reaches the open editor", () => {
    renderHook(() => useEditorEvents())
    ed().openInEditor("b")
    store.getState().catalog.updateImage("a", {
      editSettings: { ...store.getState().catalog.images[0].editSettings, exposure: 0.7 }
    })
    store.getState().catalog.syncSettings("a", ["b"], ["light"])
    expect(ed().editSettings.exposure).toBe(0.7)
  })

  it("answers that the user is adjusting a photo for as long as a drag is held", () => {
    renderHook(() => useEditorEvents())
    ed().openInEditor("a")
    expect(request("adjusting", undefined)).toBe(false)
    ed().beginInteraction()
    expect(request("adjusting", undefined)).toBe(true)
    ed().openInEditor("b") // the finger is still down
    expect(request("adjusting", undefined)).toBe(true)
    ed().endInteraction()
    expect(request("adjusting", undefined)).toBe(false)
  })

  it("closes the editor when its photo or the project goes away", () => {
    renderHook(() => useEditorEvents())
    ed().openInEditor("b")
    emit("images-removed", { ids: ["c"] })
    expect(ed().editingImageId).toBe("b")
    emit("images-removed", { ids: [], all: true })
    expect(ed().editingImageId).toBeNull()
  })
})

describe("useDevelopShortcuts", () => {
  it("handles the editor shortcuts only while mounted", () => {
    ed().openInEditor("a")
    expect(request("shortcut", { action: "zoomIn" })).toBe(false)
    const { unmount } = renderHook(() => useDevelopShortcuts())
    expect(request("shortcut", { action: "zoomIn" })).toBe(true)
    expect(ed().zoom).toBe(1.25)
    request("shortcut", { action: "cropTool" })
    expect(ed().activeTool).toBe("crop")
    request("shortcut", { action: "beforeAfter" })
    expect(ed().beforeAfter).toBe(true)
    unmount()
    expect(request("shortcut", { action: "zoomFit" })).toBe(false)
  })
})
