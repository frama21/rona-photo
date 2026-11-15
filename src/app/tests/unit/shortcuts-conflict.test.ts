import { describe, it, expect } from "vitest"
import { findShortcutConflict, isCharacterShortcut, SHORTCUTS } from "@/app/config/shortcuts.config"

describe("shortcut conflicts (SRS-CTL-017, TC-072)", () => {
  it("refuses a key another action already uses, in an overlapping context", () => {
    expect(findShortcutConflict("flagReject", { key: "p" }, {})).toBe("flagPick")
    // a rebinding that a previous override already moved away is free again
    expect(findShortcutConflict("flagReject", { key: "p" }, { flagPick: { key: "y" } })).toBeNull()
    expect(findShortcutConflict("flagReject", { key: "y" }, { flagPick: { key: "y" } })).toBe("flagPick")
  })

  it("tells the digit marks from the bare 0 (Fit in Develop), by the physical key; Shift+digit collides like the bare digit", () => {
    expect(findShortcutConflict("zoomFit", { key: "0" }, {})).toBeNull()
    expect(findShortcutConflict("flagPick", { key: "1", code: "Digit1", shift: true }, {})).toBe("rate1")
    // a binding recorded without a code (an old override) still collides with the same digit
    expect(findShortcutConflict("flagPick", { key: "6", shift: true }, {})).toBe("labelRed")
  })

  it("distinguishes modifiers, and a free key passes", () => {
    expect(findShortcutConflict("flagPick", { key: "z", ctrlOrCmd: true }, {})).toBe("undo")
    expect(findShortcutConflict("flagPick", { key: "z", ctrlOrCmd: true, shift: true }, {})).toBe("redo")
    expect(findShortcutConflict("flagPick", { key: "j" }, {})).toBeNull()
  })

  it("classifies printable-character shortcuts, not chords or arrows", () => {
    expect(isCharacterShortcut(SHORTCUTS.flagPick)).toBe(true)
    expect(isCharacterShortcut(SHORTCUTS.redEyeTool)).toBe(true) // Shift+Q is still a character key
    expect(isCharacterShortcut(SHORTCUTS.undo)).toBe(false)
    expect(isCharacterShortcut(SHORTCUTS.nextImage)).toBe(false)
  })
})
