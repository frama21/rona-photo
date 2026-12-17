import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { act, cleanup, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { SuiteWorkflowDialog } from "../../pages"

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(cleanup)

describe("SuiteWorkflowDialog", () => {
  it("shows the four steps, marks RONA as the current app, links NATA and RONA, KALA coming soon; closes with Close", async () => {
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
    // NATA and RONA link to their web apps; KALA is not out yet (design guide, 2026-12-14).
    expect(screen.getAllByRole("link").map(l => l.getAttribute("href"))).toEqual([
      "https://nata.frama.my.id",
      "https://rona.frama.my.id"
    ])
    expect(steps[2].textContent).toMatch(/Coming soon/)
    act(() => screen.getAllByRole("button", { name: "Close" }).at(-1)!.click())
    expect(useAppStore.getState().ui.suiteWorkflowOpen).toBe(false)
  })
})
