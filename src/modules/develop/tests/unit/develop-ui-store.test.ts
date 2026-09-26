import { describe, it, expect, afterEach } from "vitest"
import { request } from "@/shared/events"
import { renderHook } from "@testing-library/react"
import { useDevelopUiStore } from "../../stores/develop-ui.store"
import { useCloseSheetOnBack } from "../../hooks/use-close-sheet-on-back.hook"
import { isMaskingPanelOpen } from "../../helpers/masking-panel.helper"

afterEach(() => useDevelopUiStore.setState({ mobileBottomSheet: "none" }))

describe("develop UI store", () => {
  it("Back closes the open bottom sheet while the toolbar is mounted", () => {
    const { unmount } = renderHook(() => useCloseSheetOnBack())
    useDevelopUiStore.getState().setMobileBottomSheet("masks")
    expect(request("back", undefined)).toBe(true)
    expect(useDevelopUiStore.getState().mobileBottomSheet).toBe("none")
    expect(request("back", undefined)).toBe(false)
    unmount()
  })

  it("the Masking panel counts as open from the desktop section or the mobile sheet", () => {
    expect(isMaskingPanelOpen(["masking"], "none")).toBe(true)
    expect(isMaskingPanelOpen(["light"], "masks")).toBe(true)
    expect(isMaskingPanelOpen(["light"], "tools")).toBe(false)
  })
})
