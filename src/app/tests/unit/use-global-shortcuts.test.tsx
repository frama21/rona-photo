import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { cleanup, render } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { useGlobalShortcuts } from "../../router/layouts/hooks/use-global-shortcuts.hook"

function Host() {
  useGlobalShortcuts()
  return (
    <div>
      <button id="plain">plain</button>
      <div role="dialog">
        <button id="in-dialog">in dialog</button>
      </div>
    </div>
  )
}

const press = (el: Element, key: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }))
const flag = () => useAppStore.getState().catalog.images[0]?.flag

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useAppStore.setState(s => ({
    ui: { ...s.ui, view: "library" },
    catalog: {
      ...s.catalog,
      activeImageId: "a",
      images: [{ id: "a", fileName: "a.jpg", flag: "none", rating: 0, colorLabel: "none" }] as never
    }
  }))
})
afterEach(cleanup)

describe("global shortcuts (SRS-CTL-017, SRS-A11-007, TC-072)", () => {
  it("fires a single-key shortcut by default", () => {
    const { container } = render(<Host />)
    press(container.querySelector("#plain")!, "p")
    expect(flag()).toBe("pick")
  })

  it("does nothing for single characters when they are turned off, but chords and arrows still work", () => {
    useAppStore.getState().ui.setSingleKeyShortcuts(false)
    const { container } = render(<Host />)
    press(container.querySelector("#plain")!, "p")
    expect(flag()).toBe("none")
    press(container.querySelector("#plain")!, "a", { ctrlKey: true })
    expect(useAppStore.getState().catalog.selectedImageIds).toEqual(["a"])
  })

  it("is inert while focus is inside a dialog", () => {
    const { container } = render(<Host />)
    press(container.querySelector("#in-dialog")!, "p")
    expect(flag()).toBe("none")
  })
})
