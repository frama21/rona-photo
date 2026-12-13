/** Settings ▸ Appearance ▸ Reduce animations: a labelled switch, off by default, bound to the preference. */
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { AppearanceSection } from "../../components/sections/AppearanceSection"

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(cleanup)

describe("Reduce animations switch", () => {
  it("is off by default and flips the preference", () => {
    render(<AppearanceSection />)
    const toggle = screen.getByRole("switch", { name: "Reduce animations" })
    expect(toggle).not.toBeChecked()
    fireEvent.click(toggle)
    expect(useAppStore.getState().ui.reduceMotion).toBe(true)
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)
    expect(useAppStore.getState().ui.reduceMotion).toBe(false)
  })
})
