import { describe, it, expect, beforeEach, afterEach, vi } from "bun:test"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { DiagnosticsDialog } from "../../pages"
import { stubGetter, unstubAllGlobals } from "@/test/globals"

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
})

afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("DiagnosticsDialog (SRS-FTR-041: shown for review, copied only on request)", () => {
  it("builds the bundle while closed, shows it for review, and copies it only when Copy is pressed", async () => {
    const writeText = vi.fn(async (_text: string) => undefined)
    stubGetter(navigator, "clipboard", () => ({ writeText }))

    render(<DiagnosticsDialog />)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(writeText).not.toHaveBeenCalled()

    act(() => useAppStore.getState().ui.setDiagnosticsOpen(true))
    const dialog = await screen.findByRole("dialog")
    await waitFor(() => expect(dialog.textContent).toContain("RONA"))
    expect(writeText).not.toHaveBeenCalled() // review first, nothing sent automatically

    screen.getByRole("button", { name: "Copy" }).click()
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    expect(writeText.mock.calls[0][0]).toContain("RONA")
    await screen.findByRole("button", { name: "Copied" })
  })
})
