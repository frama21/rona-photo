/** ThemeProvider mirrors the Reduce animations preference on <html data-reduce-motion>; Reset to defaults clears it. */
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { act, cleanup, render } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { ThemeProvider } from "@/app/providers/ThemeProvider"

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.reduceMotion
})

describe("ThemeProvider reduce motion", () => {
  it("sets and removes the attribute with the preference, and Reset to defaults turns it off", () => {
    render(<ThemeProvider>{null}</ThemeProvider>)
    expect(document.documentElement.dataset.reduceMotion).toBeUndefined()
    act(() => useAppStore.getState().ui.setReduceMotion(true))
    expect(document.documentElement.dataset.reduceMotion).toBe("true")
    act(() => useAppStore.getState().ui.resetPreferences())
    expect(useAppStore.getState().ui.reduceMotion).toBe(false)
    expect(document.documentElement.dataset.reduceMotion).toBeUndefined()
  })
})
