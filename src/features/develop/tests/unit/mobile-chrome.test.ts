import { describe, it, expect, beforeEach, vi } from "vitest"
import { useDevelopUiStore } from "../../stores/develop-ui.store"
import { isEditOpen, isSheetOpen, photoLift, sheetSectionOf } from "../../helpers/mobile-chrome.helpers"

const s = () => useDevelopUiStore.getState()
// jsdom has no matchMedia: stub it.
const phone = (desktop: boolean) => {
  window.matchMedia = vi.fn(() => ({ matches: desktop }) as MediaQueryList)
}

beforeEach(() => useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true))

describe("Develop mobile chrome", () => {
  it("the sheet shows the Edit tool on the Edit tab, else the tab; Masks and Presets win", () => {
    s().setMobileBottomSheet("tools")
    s().setMobileChrome({ mobileEditTool: "color" })
    expect([isSheetOpen(s()), isEditOpen(s()), sheetSectionOf(s())]).toEqual([true, true, "color"])
    s().setMobileChrome({ mobileSection: "crop" })
    expect([isEditOpen(s()), sheetSectionOf(s())]).toEqual([false, "crop"])
    s().setMobileBottomSheet("masks")
    expect(sheetSectionOf(s())).toBe("masks")
    s().setMobileBottomSheet("none")
    expect(isSheetOpen(s())).toBe(false)
  })

  it("lifts the photo by half the stack on a phone with a panel open, never on desktop or when tucked away", () => {
    s().setMobileBottomSheet("tools")
    s().setMobileChrome({ mobileStackHeight: 300 })
    phone(false)
    expect(photoLift(s())).toBe(150)
    s().setMobileChrome({ mobilePanelHidden: true })
    expect(photoLift(s())).toBe(0)
    s().setMobileChrome({ mobilePanelHidden: false })
    phone(true)
    expect(photoLift(s())).toBe(0)
  })

  it("reset brings the first-open state back", () => {
    s().setMobileChrome({
      mobileSection: "crop",
      mobileEditTool: "hsl",
      mobilePanelHidden: true,
      mobileStackHeight: 9
    })
    s().resetMobileChrome()
    expect([s().mobileSection, s().mobileEditTool, s().mobilePanelHidden, s().mobileStackHeight]).toEqual([
      "edit",
      "light",
      false,
      0
    ])
  })
})
