import { describe, it, expect, beforeEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { useShortcutCapture } from "@/shared/components/shortcuts-panel/hooks/use-shortcut-capture.hook"
import { useShortcutsHelpStore } from "@/shared/components/shortcuts-panel/stores/shortcuts-help.store"
import { onShortcutsHelpOpenChange } from "../../helpers/shortcuts-help.helper"
import { keyLabel } from "@/shared/components/shortcuts-panel/helpers/key-label.helper"

const press = (key: string, init: KeyboardEventInit = {}) =>
  act(
    () =>
      void window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }))
  )

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useShortcutsHelpStore.setState(useShortcutsHelpStore.getInitialState(), true)
})

describe("shortcut rebinding", () => {
  it("the next key becomes the binding; modifiers alone wait; Escape cancels", () => {
    renderHook(() => useShortcutCapture())
    act(() => useShortcutsHelpStore.getState().setCapturing("zoomFit"))
    press("Shift")
    expect(useShortcutsHelpStore.getState().capturing).toBe("zoomFit")
    press("J", { shiftKey: true })
    expect(useAppStore.getState().ui.shortcutOverrides.zoomFit).toMatchObject({ key: "j", shift: true })
    expect(useShortcutsHelpStore.getState().capturing).toBeNull()
    act(() => useShortcutsHelpStore.getState().setCapturing("zoomIn"))
    press("Escape")
    expect(useShortcutsHelpStore.getState().capturing).toBeNull()
    expect(useAppStore.getState().ui.shortcutOverrides.zoomIn).toBeUndefined()
  })

  it("a key another shortcut uses is refused with a message; closing the dialog clears it", () => {
    const { unmount } = renderHook(() => useShortcutCapture())
    act(() => useShortcutsHelpStore.getState().setCapturing("zoomFit"))
    press("z", { ctrlKey: true, metaKey: true }) // undo
    expect(useAppStore.getState().ui.shortcutOverrides.zoomFit).toBeUndefined()
    expect(useShortcutsHelpStore.getState().conflict).toBeTruthy()
    unmount()
    expect(useShortcutsHelpStore.getState().conflict).toBeNull()
  })

  it("closing stops a rebinding in progress", () => {
    useShortcutsHelpStore.getState().setCapturing("undo")
    onShortcutsHelpOpenChange(false)
    expect(useShortcutsHelpStore.getState().capturing).toBeNull()
    expect(useAppStore.getState().ui.shortcutsHelpOpen).toBe(false)
  })

  it("key labels: arrows as symbols, Space spelled out, letters upper-cased", () => {
    expect(["ArrowLeft", " ", "k", "Enter"].map(keyLabel)).toEqual(["←", "Space", "K", "Enter"])
  })
})
