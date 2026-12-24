/** Keeps the record's "shown from the embedded preview" flag in step with the last decode of the original. */
import { describe, expect, it, beforeEach, spyOn } from "bun:test"
import { useAppStore } from "@/app/stores"
import { setEmbeddedPreview } from "@/shared/services/processing/services/embedded-preview.service"
import { makeImageRecord } from "@/test/factories"

const flag = () => useAppStore.getState().catalog.images[0].fromEmbeddedPreview

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useAppStore.setState(s => ({ catalog: { ...s.catalog, images: [makeImageRecord("a")] } }))
})

describe("setEmbeddedPreview", () => {
  it("sets the flag and clears it again", () => {
    setEmbeddedPreview("a", true)
    expect(flag()).toBe(true)
    setEmbeddedPreview("a", false)
    expect(flag()).toBeUndefined()
  })

  it("does not touch the catalog when nothing changes or the photo is gone", () => {
    const update = spyOn(useAppStore.getState().catalog, "updateImage")
    setEmbeddedPreview("a", false)
    setEmbeddedPreview("gone", true)
    expect(update).not.toHaveBeenCalled()
    update.mockRestore()
  })
})
