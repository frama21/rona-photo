/** The diagnostics text for review: built when the dialog opens, copied only on the button press. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGetter, unstubAllGlobals } from "@/test/globals"

const announce = vi.fn<(message: string, politeness?: string) => void>()
await mockModule("@/shared/components/a11y", async original => ({ ...original, announce }))
const buildDiagnostics = vi.fn(async () => ({ app: "rona" }))
await mockModule("@/features/diagnostics/helpers", async original => ({
  ...original,
  buildDiagnostics,
  formatDiagnostics: (bundle: unknown) => `REPORT ${JSON.stringify(bundle)}`
}))

import { useAppStore } from "@/app/stores"
import { DiagnosticsReport } from "../../../components/DiagnosticsReport"

const open = (value: boolean) => act(() => useAppStore.getState().ui.setDiagnosticsOpen(value))

beforeEach(() => {
  vi.clearAllMocks()
  buildDiagnostics.mockImplementation(async () => ({ app: "rona" }))
  open(false)
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("DiagnosticsReport", () => {
  it("builds nothing while the dialog is closed, and shows the placeholder with Copy disabled", () => {
    render(<DiagnosticsReport />)
    expect(screen.getByText("Preparing…")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Copy" })).toBeDisabled()
    expect(buildDiagnostics).not.toHaveBeenCalled()
  })

  it("shows the formatted report once built, and enables Copy", async () => {
    open(true)
    render(<DiagnosticsReport />)
    expect(await screen.findByText('REPORT {"app":"rona"}')).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Copy" })).toBeEnabled()
  })

  it("copies the text on the button press, confirms it and announces it", async () => {
    const writeText = vi.fn(async (_: string) => undefined)
    stubGetter(navigator, "clipboard", () => ({ writeText }))
    open(true)
    render(<DiagnosticsReport />)
    await screen.findByText('REPORT {"app":"rona"}')
    expect(writeText).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Copy" }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument())
    expect(writeText).toHaveBeenCalledWith('REPORT {"app":"rona"}')
    expect(announce).toHaveBeenCalledWith("Copied")
  })

  it("announces the failure assertively and keeps Copy when the clipboard refuses", async () => {
    stubGetter(navigator, "clipboard", () => ({
      writeText: async () => {
        throw new Error("denied")
      }
    }))
    open(true)
    render(<DiagnosticsReport />)
    await screen.findByText('REPORT {"app":"rona"}')
    fireEvent.click(screen.getByRole("button", { name: "Copy" }))
    await waitFor(() =>
      expect(announce).toHaveBeenCalledWith("Could not copy. Select the text and copy it manually.", "assertive")
    )
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument()
  })

  it("forgets the report and the copied mark when the dialog closes", async () => {
    stubGetter(navigator, "clipboard", () => ({ writeText: async () => undefined }))
    open(true)
    render(<DiagnosticsReport />)
    await screen.findByText('REPORT {"app":"rona"}')
    fireEvent.click(screen.getByRole("button", { name: "Copy" }))
    await screen.findByRole("button", { name: "Copied" })
    open(false)
    expect(screen.getByText("Preparing…")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Copy" })).toBeDisabled()
  })

  it("drops a report that finishes after the dialog closed", async () => {
    let finish!: (v: unknown) => void
    buildDiagnostics.mockImplementation(() => new Promise(res => (finish = res)) as never)
    open(true)
    render(<DiagnosticsReport />)
    await waitFor(() => expect(buildDiagnostics).toHaveBeenCalled())
    open(false)
    await act(async () => finish({ app: "late" }))
    expect(screen.queryByText(/REPORT/)).toBeNull()
    expect(screen.getByText("Preparing…")).toBeInTheDocument()
  })

  it("closes the dialog with Close", () => {
    open(true)
    render(<DiagnosticsReport />)
    fireEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(useAppStore.getState().ui.diagnosticsOpen).toBe(false)
  })
})
