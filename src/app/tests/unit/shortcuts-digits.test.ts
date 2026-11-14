import { describe, it, expect } from "vitest"
import { matchShortcut, SHORTCUTS } from "@/app/config/shortcuts.config"
import { migratePrefs } from "@/app/stores/helpers/migrations.helper"

/** A key event with the fields the matcher reads. */
const press = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init)

describe("catalogue digit shortcuts match the physical key (ADR-0039)", () => {
  it("Shift+1 rates one star whatever character the layout types", () => {
    expect(matchShortcut(press({ key: "!", code: "Digit1", shiftKey: true }), SHORTCUTS.rate1)).toBe(true) // US
    expect(matchShortcut(press({ key: "&", code: "Digit1", shiftKey: true }), SHORTCUTS.rate1)).toBe(true) // AZERTY-like
    expect(matchShortcut(press({ key: "1", code: "Numpad1", shiftKey: true }), SHORTCUTS.rate1)).toBe(true)
  })

  it("the bare digit and a different digit do not match", () => {
    expect(matchShortcut(press({ key: "1", code: "Digit1" }), SHORTCUTS.rate1)).toBe(false)
    expect(matchShortcut(press({ key: "@", code: "Digit2", shiftKey: true }), SHORTCUTS.rate1)).toBe(false)
  })

  it("Shift+0 clears and the bare 0 stays Fit in Develop", () => {
    expect(matchShortcut(press({ key: ")", code: "Digit0", shiftKey: true }), SHORTCUTS.rate0)).toBe(true)
    expect(matchShortcut(press({ key: "0", code: "Digit0" }), SHORTCUTS.zoomFit)).toBe(true)
    expect(matchShortcut(press({ key: "0", code: "Digit0" }), SHORTCUTS.rate0)).toBe(false)
  })

  it("P and X are letters, with no unflag key", () => {
    expect(matchShortcut(press({ key: "p", code: "KeyP" }), SHORTCUTS.flagPick)).toBe(true)
    expect("flagUnflag" in SHORTCUTS).toBe(false)
    expect("labelPurple" in SHORTCUTS).toBe(false)
  })
})

describe("preference migration 3 to 4", () => {
  it("gives a remapped digit its physical code, turns a shifted symbol into its digit, and drops removed actions", () => {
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
      flagPick: { key: "y" }
    })
  })
})
