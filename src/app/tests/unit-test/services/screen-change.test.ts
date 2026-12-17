import { describe, it, expect, beforeEach } from "bun:test"
import { getAnnouncerState, resetAnnouncer } from "@/shared/components/a11y/services/announcer.service"
import {
  applyScreenChange,
  resetScreenChange
} from "../../../router/layouts/screen/services/screen-change.service"

/**
 * Puts a main landmark with the given name on the page.
 * @param label - Its accessible name.
 */
function showScreen(label: string): void {
  document.body.innerHTML = `<main id="main-content" aria-label="${label}"></main>`
}

beforeEach(() => {
  resetScreenChange()
  resetAnnouncer()
  document.body.innerHTML = ""
  document.title = "RONA — Photo Editor"
  ;(document.activeElement as HTMLElement | null)?.blur()
})

describe("applyScreenChange", () => {
  it("names the tab after the screen, but does not announce or take focus on the first screen (page load)", () => {
    showScreen("Photo library")
    applyScreenChange()
    expect(document.title).toBe("Photo library — RONA")
    expect(getAnnouncerState().polite).toBe("")
    expect(document.activeElement).toBe(document.body)
  })

  it("on a later screen change: announces it and focuses main; a re-mount of the same screen does neither", () => {
    showScreen("Welcome")
    applyScreenChange()
    showScreen("Photo library")
    applyScreenChange()
    expect(getAnnouncerState().polite).toBe("Photo library")
    expect(document.activeElement).toBe(document.getElementById("main-content"))
    resetAnnouncer()
    applyScreenChange() // StrictMode-style second run
    expect(getAnnouncerState().polite).toBe("")
  })

  it("leaves focus alone when something (e.g. an opening dialog) already holds it", () => {
    showScreen("Welcome")
    applyScreenChange()
    document.body.innerHTML = `<main id="main-content" aria-label="Photo library"></main><button id="dlg">OK</button>`
    document.getElementById("dlg")!.focus()
    applyScreenChange()
    expect(document.activeElement).toBe(document.getElementById("dlg"))
    expect(document.title).toBe("Photo library — RONA")
  })
})

describe("applyScreenChange follows a replaced landmark", () => {
  it("focus moves to the new main when the screen swaps it while opening (Develop: no-image gate, then the viewer)", async () => {
    showScreen("Welcome")
    applyScreenChange()
    showScreen("Develop")
    applyScreenChange()
    const gate = document.getElementById("main-content")!
    expect(document.activeElement).toBe(gate)
    showScreen("Develop") // the viewer's main replaces the gate's: focus falls to the body
    await new Promise(r => setTimeout(r, 0))
    expect(document.activeElement).toBe(document.getElementById("main-content"))
  })
})
