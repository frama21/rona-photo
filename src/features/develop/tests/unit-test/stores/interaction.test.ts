/** Ref-counted drag flag: draft rendering lasts exactly as long as one drag runs. */
import { describe, it, expect, beforeEach } from "vitest"
import { resetStore } from "../../../../../test/store-test-utils"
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
