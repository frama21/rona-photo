import { describe, it, expect, beforeEach } from "vitest"
import { renderHook } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { makeImageRecord } from "../../../../../tests/factories"
import { useEnhanceTargets } from "../../hooks/use-enhance-targets.hook"
import { useEnhanceStore } from "../../stores/enhance.store"
import { onEnhanceOpenChange } from "../../helpers/enhance.helper"

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useEnhanceStore.setState(useEnhanceStore.getInitialState(), true)
})

describe("enhancement dialog state", () => {
  it("targets only the RAW photos and counts the rest as skipped", () => {
    useAppStore.setState(s => {
      s.catalog.images = [
        makeImageRecord("a", { isRaw: true }),
        makeImageRecord("b"),
        makeImageRecord("c", { isRaw: true })
      ]
      s.ui.enhanceTargetIds = ["a", "b", "c"]
    })
    const { result } = renderHook(() => useEnhanceTargets())
    expect(result.current.rawTargets.map(i => i.id)).toEqual(["a", "c"])
    expect(result.current.rawCount).toBe(2)
    expect(result.current.skipped).toBe(1)
    expect(result.current.previewImage?.id).toBe("a")
  })

  it("reset restores the defaults but keeps the probed models", () => {
    const s = useEnhanceStore.getState()
    s.set({
      selected: "superres",
      strength: 10,
      scale: 4,
      mode: "replace",
      models: { denoise: false, superres: true }
    })
    s.reset()
    const r = useEnhanceStore.getState()
    expect([r.selected, r.strength, r.scale, r.mode]).toEqual([null, 50, 2, "duplicate"])
    expect(r.models).toEqual({ denoise: false, superres: true })
  })

  it("the dialog only closes itself", () => {
    useAppStore.getState().ui.openModal("enhance", { imageIds: ["a"] })
    onEnhanceOpenChange(true)
    expect(useAppStore.getState().ui.enhanceDialogOpen).toBe(true)
    onEnhanceOpenChange(false)
    expect(useAppStore.getState().ui.enhanceDialogOpen).toBe(false)
  })
})
