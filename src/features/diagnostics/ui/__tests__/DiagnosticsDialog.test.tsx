import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { useAppStore } from "@/shared/store"
import { DiagnosticsDialog } from "../DiagnosticsDialog"

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
})

afterEach(cleanup)

describe("DiagnosticsDialog (SRS-FTR-041: shown for review, copied only on request)", () => {
  it("builds the bundle while closed, shows it for review, and copies it only when Copy is pressed", async () => {
    const writeText = vi.fn(async (_text: string) => undefined)
    Object.assign(navigator, { clipboard: { writeText } })

    render(<DiagnosticsDialog />)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(writeText).not.toHaveBeenCalled()

    act(() => useAppStore.getState().ui.setDiagnosticsOpen(true))
    const dialog = await screen.findByRole("dialog")
    await waitFor(() => expect(dialog.textContent).toContain("LUMEN"))
    expect(writeText).not.toHaveBeenCalled() // review first, nothing sent automatically

    screen.getByRole("button", { name: "Copy" }).click()
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    expect(writeText.mock.calls[0][0]).toContain("LUMEN")
    await screen.findByRole("button", { name: "Copied" })
  })
})
