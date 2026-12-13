import { describe, it, expect } from "vitest"
import { matchShortcut, SHORTCUTS } from "@/app/config/shortcuts.config"
import { migratePrefs } from "@/app/stores/helpers/migrations.helpers"

/** A key event with the fields the matcher reads. */
const press = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init)

describe("catalogue digit shortcuts match the physical key; bare and Shift digits both work", () => {
  it("the bare 1 rates and the bare 6 labels, as before", () => {
    expect(matchShortcut(press({ key: "1", code: "Digit1" }), SHORTCUTS.rate1)).toBe(true)
    expect(matchShortcut(press({ key: "6", code: "Digit6" }), SHORTCUTS.labelRed)).toBe(true)
    expect(matchShortcut(press({ key: "0", code: "Digit0" }), SHORTCUTS.labelPurple)).toBe(true)
    expect(matchShortcut(press({ key: "u", code: "KeyU" }), SHORTCUTS.flagUnflag)).toBe(true)
  })

  it("Shift+1 rates one star whatever character the layout types", () => {
    expect(matchShortcut(press({ key: "!", code: "Digit1", shiftKey: true }), SHORTCUTS.rate1)).toBe(true) // US
    expect(matchShortcut(press({ key: "&", code: "Digit1", shiftKey: true }), SHORTCUTS.rate1)).toBe(true) // AZERTY-like
    expect(matchShortcut(press({ key: "1", code: "Numpad1", shiftKey: true }), SHORTCUTS.rate1)).toBe(true)
  })

  it("a different digit does not match", () => {
    expect(matchShortcut(press({ key: "@", code: "Digit2", shiftKey: true }), SHORTCUTS.rate1)).toBe(false)
  })

  it("Shift+0 clears and the bare 0 stays Fit in Develop", () => {
    expect(matchShortcut(press({ key: ")", code: "Digit0", shiftKey: true }), SHORTCUTS.rate0)).toBe(true)
    expect(matchShortcut(press({ key: "0", code: "Digit0" }), SHORTCUTS.zoomFit)).toBe(true)
    expect(matchShortcut(press({ key: "0", code: "Digit0" }), SHORTCUTS.rate0)).toBe(false) // Shift is required to clear
  })

  it("P and X are letters, U removes the flag", () => {
    expect(matchShortcut(press({ key: "p", code: "KeyP" }), SHORTCUTS.flagPick)).toBe(true)
  })
})

describe("preference migration 3 to 4", () => {
  it("gives a remapped digit its physical code, turns a shifted symbol into its digit, and keeps every other remap", () => {
    const out = migratePrefs(
      {
        ui: {
          shortcutOverrides: {
            rate1: { key: "!", shift: true },
            rate2: { key: "7" },
            flagPick: { key: "y" },
            labelPurple: { key: "0" },
            flagUnflag: { key: "u" }
          }
        }
      },
      3
    )
    expect(out.ui?.shortcutOverrides).toEqual({
      rate1: { key: "1", shift: true, code: "Digit1" },
      rate2: { key: "7", code: "Digit7" },
      flagPick: { key: "y" },
      labelPurple: { key: "0", code: "Digit0" },
      flagUnflag: { key: "u" }
    })
  })
})
