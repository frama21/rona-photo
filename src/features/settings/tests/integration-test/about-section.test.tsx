/** Settings > About (design-system: SettingsDialog, RONA 2026-12-14): the suite workflow moved here from the Help menu. */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { registerModals, useAppStore, useInstallStore } from "@/app/stores"
import { Toaster } from "@/shared/components/ui/Toast"
import { makeImageRecord } from "@/test/factories"
import { AboutSection } from "../../components/sections"

afterEach(() => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
  useInstallStore.setState({ offer: null, installed: false })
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

  it("says no project is open until one is", () => {
    render(<AboutSection />)
    expect(screen.getByText("No project open.")).toBeInTheDocument()
    expect(screen.queryByText("Storage mode")).toBeNull()
  })

  it("lists the open project with its storage mode and photo count", () => {
    useAppStore.setState(s => {
      s.catalog.projectId = "p1"
      s.catalog.projectName = "Holiday"
      s.catalog.projectMode = "directory"
      s.catalog.images = [makeImageRecord("a"), makeImageRecord("b"), makeImageRecord("c")]
    })
    const { unmount } = render(<AboutSection />)
    expect(screen.getByText("Holiday")).toBeInTheDocument()
    expect(screen.getByText("Folder-bound")).toBeInTheDocument()
    expect(screen.getByText("3")).toBeInTheDocument()
    unmount()
    useAppStore.setState(s => void (s.catalog.projectMode = "opfs"))
    render(<AboutSection />)
    expect(screen.getByText("Browser storage (OPFS)")).toBeInTheDocument()
  })

  it("Install RONA shows the browser's own prompt once, and points to its menu when there is no offer", async () => {
    const prompt = vi.fn(async () => undefined)
    useInstallStore.setState({ offer: Object.assign(new Event("beforeinstallprompt"), { prompt }) })
    render(
      <>
        <AboutSection />
        <Toaster />
      </>
    )
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Install RONA" })))
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(useInstallStore.getState().offer).toBeNull() // the offer is single-use
    expect(screen.queryByText(/Use your browser's install option/)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Install RONA" }))
    expect(await screen.findByText(/Use your browser's install option/)).toBeInTheDocument()
    expect(prompt).toHaveBeenCalledTimes(1)
  })
})
