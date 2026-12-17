/** Shortcut text and keycaps: tooltip strings, the legend under the work area, the conflict message, key labels. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, render, renderHook, screen } from "@testing-library/react"
import { resetModules } from "@/test/modules"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import { useAppStore } from "@/app/stores"
import type { ShortcutDef } from "@/app/config"
import { formatShortcut } from "@/shared/components/shortcut-key/helpers"
import { useShortcutKey } from "@/shared/components/shortcut-key"
import { KeyCombo, LegendKeys, ShortcutLegend } from "@/shared/components/ShortcutLegend"
import { LEGEND_ITEMS } from "@/shared/components/ShortcutLegend/constants"
import { ConflictMessage } from "@/shared/components/ShortcutsPanel/components"
import { keyLabel } from "@/shared/components/ShortcutsPanel/helpers"
import { useShortcutsHelpStore } from "@/shared/components/ShortcutsPanel/stores"

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(() => {
  cleanup()
  unstubAllGlobals()
  useShortcutsHelpStore.setState({ conflict: null })
})

describe("formatShortcut", () => {
  it("joins modifiers and the key with plus signs, spelling arrows and Space", () => {
    expect(formatShortcut({ key: "z", ctrlOrCmd: true })).toBe("Ctrl+Z")
    expect(formatShortcut({ key: "z", ctrlOrCmd: true, shift: true })).toBe("Ctrl+Shift+Z")
    expect(formatShortcut({ key: "x", alt: true })).toBe("Alt+X")
    expect(formatShortcut({ key: "ArrowLeft" })).toBe("←")
    expect(formatShortcut({ key: "ArrowRight" })).toBe("→")
    expect(formatShortcut({ key: "ArrowUp" })).toBe("↑")
    expect(formatShortcut({ key: "ArrowDown" })).toBe("↓")
    expect(formatShortcut({ key: " " })).toBe("Space")
    expect(formatShortcut({ key: "Escape" })).toBe("Escape")
  })

  it("names a digit shortcut by its physical key", () => {
    expect(formatShortcut({ key: "!", code: "Digit1", shift: true })).toBe("Shift+1")
  })

  it("uses the Mac symbols, run together, on a Mac", async () => {
    stubGetter(navigator, "userAgent", () => "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")
    resetModules()
    const mac = await import("@/shared/components/shortcut-key/helpers")
    const def: ShortcutDef = { key: "z", ctrlOrCmd: true, alt: true, shift: true }
    expect(mac.formatShortcut(def)).toBe("⌘⌥⇧Z")
  })
})

describe("useShortcutKey", () => {
  it("reads the default shortcut of an action, and the user's remap once there is one", () => {
    const { result } = renderHook(() => useShortcutKey("flagPick"))
    expect(result.current).toBe("P")
    act(() => useAppStore.getState().ui.setShortcutOverride("flagPick", { key: "k", ctrlOrCmd: true }))
    expect(result.current).toBe("Ctrl+K")
  })
})

describe("KeyCombo and LegendKeys", () => {
  it("joins the keys of a combination with a dim plus and shows Mod as Ctrl", () => {
    const { container } = render(<KeyCombo keys={["Mod", "Shift", "Z"]} />)
    expect([...container.querySelectorAll("kbd")].map(k => k.textContent)).toEqual(["Ctrl", "Shift", "Z"])
    expect(container.querySelectorAll("[aria-hidden='true']")).toHaveLength(2)
  })

  it("shows Mod as the Command symbol on a Mac", async () => {
    stubGetter(navigator, "platform", () => "MacIntel")
    resetModules()
    const mac = await import("@/shared/components/ShortcutLegend")
    const { container } = render(<mac.KeyCombo keys={["Mod", "S"]} />)
    expect([...container.querySelectorAll("kbd")].map(k => k.textContent)).toEqual(["⌘", "S"])
  })

  it("adds the end of a range after a dash", () => {
    const { container } = render(<LegendKeys item={{ keys: ["Shift", "1"], to: ["5"], labelKey: "x" }} />)
    expect(container.textContent).toBe("Shift+1–5")
  })

  it("adds an alternative after the word or", () => {
    const { container } = render(<LegendKeys item={{ keys: ["P"], or: ["X"], labelKey: "x" }} />)
    expect(container.textContent).toBe("PorX")
  })

  it("shows a single combination alone", () => {
    const { container } = render(<LegendKeys item={{ keys: ["E"], labelKey: "x" }} />)
    expect(container.textContent).toBe("E")
  })
})

describe("ShortcutLegend", () => {
  it("lists the screen's shortcuts with what each does", () => {
    render(<ShortcutLegend screen="library" />)
    const note = screen.getByRole("note", { name: "Shortcuts" })
    expect(note.textContent).toContain("Rate")
    expect(note.textContent).toContain("Full screen")
    expect(note.querySelectorAll(":scope > span")).toHaveLength(LEGEND_ITEMS.library.length)
    cleanup()
    render(<ShortcutLegend screen="develop" />)
    expect(screen.getByRole("note").textContent).toContain("Before/after")
  })

  it("is hidden when hints are off or single-key shortcuts are off", () => {
    useAppStore.getState().ui.setShowShortcutHints(false)
    const { container } = render(<ShortcutLegend screen="library" />)
    expect(container.firstChild).toBeNull()
    act(() => {
      useAppStore.getState().ui.setShowShortcutHints(true)
      useAppStore.getState().ui.setSingleKeyShortcuts(false)
    })
    expect(container.firstChild).toBeNull()
  })
})

describe("ConflictMessage", () => {
  it("is empty until a binding is refused, then alerts with the reason", () => {
    const { container } = render(<ConflictMessage />)
    expect(container.firstChild).toBeNull()
    act(() => useShortcutsHelpStore.getState().setConflict("Already used by Pick"))
    expect(screen.getByRole("alert").textContent).toBe("Already used by Pick")
  })
})

describe("keyLabel", () => {
  it("shows arrows as symbols, spells Space, upper-cases one character and keeps longer names", () => {
    expect(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "a", "Escape"].map(keyLabel)).toEqual([
      "←",
      "→",
      "↑",
      "↓",
      "Space",
      "A",
      "Escape"
    ])
  })
})
