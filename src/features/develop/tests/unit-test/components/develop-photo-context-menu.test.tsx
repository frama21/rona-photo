/** The right-click menu around the Develop viewer: desktop only, with the RAW-only Enhancement entry. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "../../../../../test/store-test-utils"
import { DevelopPhotoContextMenu } from "../../../components/PhotoInfo/actions/components/DevelopPhotoContextMenu"

type Listener = (e: { matches: boolean }) => void
let listeners: Listener[] = []
let removed = 0

/** A matchMedia whose desktop query matches or not, and whose change listeners the test can fire. */
const stubMedia = (desktop: boolean) =>
  stubGlobal("matchMedia", (query: string) => ({
    matches: desktop,
    media: query,
    addEventListener: (_: string, l: Listener) => void listeners.push(l),
    removeEventListener: (_: string, l: Listener) => {
      removed++
      listeners = listeners.filter(x => x !== l)
    }
  }))

const raw = () => makeImageRecord("a", { isRaw: true })

beforeEach(() => {
  resetStore(["a"])
  useAppStore.getState().catalog.updateImage("a", { isRaw: true })
  listeners = []
  removed = 0
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

const openMenu = () => fireEvent.contextMenu(screen.getByTestId("viewer"))

describe("DevelopPhotoContextMenu", () => {
  it("opens the photo menu on right-click in the desktop layout and offers Enhancement for a RAW", async () => {
    stubMedia(true)
    render(
      <DevelopPhotoContextMenu image={raw()}>
        <div data-testid="viewer">viewer</div>
      </DevelopPhotoContextMenu>
    )
    openMenu()
    const enhance = await screen.findByRole("menuitem", { name: /Enhancement/ })
    expect(enhance.getAttribute("aria-disabled")).not.toBe("true")
    expect(screen.queryByRole("menuitem", { name: /Edit in Develop/ })).toBeNull()
    fireEvent.click(enhance)
    expect(useAppStore.getState().ui.enhanceTargetIds).toEqual(["a"])
    expect(useAppStore.getState().ui.enhanceDialogOpen).toBe(true)
  })

  it("does not open any menu in the phone layout", () => {
    stubMedia(false)
    render(
      <DevelopPhotoContextMenu image={raw()}>
        <div data-testid="viewer">viewer</div>
      </DevelopPhotoContextMenu>
    )
    openMenu()
    expect(screen.queryByRole("menu")).toBeNull()
    expect(screen.queryByRole("menuitem")).toBeNull()
  })

  it("follows layout changes while mounted and stops listening on unmount", () => {
    stubMedia(false)
    const { unmount } = render(
      <DevelopPhotoContextMenu image={raw()}>
        <div data-testid="viewer">viewer</div>
      </DevelopPhotoContextMenu>
    )
    expect(listeners).toHaveLength(1)
    act(() => listeners[0]({ matches: true }))
    openMenu()
    expect(screen.queryByRole("menuitem", { name: /Enhancement/ })).not.toBeNull()
    unmount()
    expect(removed).toBe(1)
    expect(listeners).toHaveLength(0)
  })
})
