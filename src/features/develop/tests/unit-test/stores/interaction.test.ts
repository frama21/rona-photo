/** Ref-counted drag flag: draft rendering lasts exactly as long as one drag runs. */
import { describe, it, expect, beforeEach } from "bun:test"
import { resetStore } from "../../../../../test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../../../stores"
import { frameFor, renderInputs } from "../../../helpers"

const ed = () => useEditorStore.getState()

beforeEach(() => {
  resetStore(["a", "b"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
})

describe("interactions", () => {
  it("counts nested drags and never goes below 0", () => {
    ed().endInteraction()
    expect(ed().interactions).toBe(0)
    ed().beginInteraction()
    ed().beginInteraction()
    ed().endInteraction()
    expect(ed().interactions).toBe(1)
    ed().endInteraction()
    ed().endInteraction()
    expect(ed().interactions).toBe(0)
  })

  it("resets when another photo opens or the editor closes", () => {
    ed().beginInteraction()
    ed().openInEditor("b")
    expect(ed().interactions).toBe(0)
    ed().beginInteraction()
    ed().closeEditor()
    expect(ed().interactions).toBe(0)
  })

  it("a drag still running when another photo opens stays with the photo it began on", () => {
    const photo = (id: string) => useAppStore.getState().catalog.images.find(i => i.id === id)!
    ed().beginInteraction()
    ed().setAdjustment("exposure", 1)
    ed().openInEditor("b")
    ed().setAdjustment("exposure", 2)
    ed().commitHistory("Exposure +2.00")
    ed().endInteraction()
    expect(photo("b")).toMatchObject({ history: [], processed: false })
    expect(photo("b").editSettings.exposure).toBe(0)
    expect(ed().editSettings.exposure).toBe(0)
    expect(photo("a").editSettings.exposure).toBe(2)
    expect(photo("a").history.map(h => [h.label, h.settings.exposure])).toEqual([["Exposure +2.00", 2]])
    // The next edit belongs to the open photo again.
    ed().setAdjustment("exposure", 0.5)
    ed().commitHistory("Exposure +0.50")
    expect(photo("b").history).toHaveLength(1)
    expect(photo("a").history).toHaveLength(1)
  })

  it("renderInputs changes only when the draft state flips; frameFor carries it", () => {
    const store = resetStore(["a"])
    const image = store.getState().catalog.images[0]
    const idle = renderInputs(ed())
    ed().beginInteraction()
    const dragging = renderInputs(ed())
    ed().beginInteraction()
    const twice = renderInputs(ed())
    expect(dragging.some((v, i) => v !== idle[i])).toBe(true)
    expect(twice).toEqual(dragging)
    expect(frameFor(store.getState(), image).draft).toBe(true)
    ed().endInteraction()
    ed().endInteraction()
    expect(frameFor(store.getState(), image).draft).toBe(false)
  })
})
