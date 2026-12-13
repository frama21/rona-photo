import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { SuiteWorkflowDialog } from "../../pages/SuiteWorkflowPage"

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(cleanup)

describe("SuiteWorkflowDialog", () => {
  it("shows the four steps, marks RONA as the current app and closes with Close", async () => {
    render(<SuiteWorkflowDialog />)
    act(() => useAppStore.getState().ui.openModal("suite-workflow"))
    const dialog = await screen.findByRole("dialog")
    expect(dialog.textContent).toMatch(/Three apps, one project folder/)
    const steps = screen.getAllByRole("listitem")
    expect(steps).toHaveLength(4)
    expect(steps.map(s => s.textContent)).toEqual([
      expect.stringContaining("NATA — Sort"),
      expect.stringContaining("RONA — Edit"),
      expect.stringContaining("KALA — Video"),
      expect.stringContaining("AI agent (optional)")
    ])
    expect(steps[1].textContent).toMatch(/You are here/)
    expect(screen.getAllByText("You are here")).toHaveLength(1)
    expect(screen.queryAllByRole("link")).toHaveLength(0)
    act(() => screen.getAllByRole("button", { name: "Close" }).at(-1)!.click())
    expect(useAppStore.getState().ui.suiteWorkflowOpen).toBe(false)
  })
})
