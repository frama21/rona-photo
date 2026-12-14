/** Settings > About (design-system: SettingsDialog, RONA 2026-12-14): the suite workflow moved here from the Help menu. */
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { registerModals, useAppStore } from "@/app/stores"
import { AboutSection } from "../../components/sections"

afterEach(() => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe("Settings > About", () => {
  it("opens the suite workflow and the diagnostic info from its two action buttons", () => {
    registerModals(["suite-workflow", "diagnostics"])
    render(<AboutSection />)
    fireEvent.click(screen.getByRole("button", { name: "Suite workflow" }))
    expect(useAppStore.getState().ui.suiteWorkflowOpen).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Copy diagnostic info" }))
    expect(useAppStore.getState().ui.diagnosticsOpen).toBe(true)
  })
})
