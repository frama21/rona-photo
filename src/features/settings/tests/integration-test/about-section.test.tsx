/** Settings > About (design-system: SettingsDialog, RONA 2026-12-14): the suite workflow moved here from the Help menu. */
import { afterEach, describe, expect, it } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { registerModals, useAppStore, useInstallStore } from "@/app/stores"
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

  it("links GitHub, after Copy diagnostic info, to the repository in a new tab", () => {
    registerModals(["suite-workflow", "diagnostics"])
    render(<AboutSection />)
    const github = screen.getByRole("link", { name: "GitHub" })
    expect(github).toHaveAttribute("href", "https://github.com/frama21/rona-photo")
    expect(github).toHaveAttribute("target", "_blank")
    expect(github).toHaveAttribute("rel", "noopener noreferrer")
    expect(github.previousElementSibling).toBe(screen.getByRole("button", { name: "Copy diagnostic info" }))
  })

  it("shows Install RONA beside Suite workflow until RONA is installed", () => {
    registerModals(["suite-workflow", "diagnostics"])
    useInstallStore.setState({ installed: false })
    const { unmount } = render(<AboutSection />)
    const install = screen.getByRole("button", { name: "Install RONA" })
    expect(install.parentElement).toBe(screen.getByRole("button", { name: "Suite workflow" }).parentElement)
    expect(install.previousElementSibling).toBe(screen.getByRole("button", { name: "Suite workflow" }))
    unmount()
    useInstallStore.setState({ installed: true })
    render(<AboutSection />)
    expect(screen.queryByRole("button", { name: "Install RONA" })).not.toBeInTheDocument()
    useInstallStore.setState({ installed: false })
  })
})
