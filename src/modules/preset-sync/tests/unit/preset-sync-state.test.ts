import { describe, it, expect, beforeEach } from "vitest"
import { renderHook } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { makeImageRecord } from "../../../../../tests/factories"
import { useSyncSource } from "../../hooks/use-sync-source.hook"
import { usePresetSyncStore } from "../../stores/preset-sync.store"

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  usePresetSyncStore.setState(usePresetSyncStore.getInitialState(), true)
})

describe("sync dialog state", () => {
  it("per-photo panels start unticked; toggling adds and removes; reset restores the defaults", () => {
    const s = usePresetSyncStore.getState()
    expect(s.checked).not.toContain("crop")
    expect(s.checked).not.toContain("retouch")
    expect(s.checked).not.toContain("geometry")
    s.togglePanel("crop", true)
    expect(usePresetSyncStore.getState().checked).toContain("crop")
    s.togglePanel("light", false)
    expect(usePresetSyncStore.getState().checked).not.toContain("light")
    usePresetSyncStore.getState().reset()
    expect(usePresetSyncStore.getState().checked).toContain("light")
    expect(usePresetSyncStore.getState().checked).not.toContain("crop")
  })

  it("the active photo is the source and the rest of the selection the targets", () => {
    useAppStore.setState(s => {
      s.catalog.images = [makeImageRecord("a"), makeImageRecord("b"), makeImageRecord("c")]
      s.catalog.activeImageId = "b"
      s.catalog.selectedImageIds = ["a", "b", "c"]
    })
    const { result } = renderHook(() => useSyncSource())
    expect(result.current.source?.id).toBe("b")
    expect(result.current.targetIds).toEqual(["a", "c"])
  })
})
