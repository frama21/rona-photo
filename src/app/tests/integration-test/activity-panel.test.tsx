/** The activity card (import → prepare): stages, progress, why it waits, cancel — on every screen size. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { render, screen, cleanup, fireEvent } from "@testing-library/react"
import { act } from "react"
import { useAppStore } from "@/app/stores"
import { ActivityPanel } from "@/app/router/layouts/activity/ActivityPanel"

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(cleanup)

const start = () => {
  const s = useAppStore.getState().status
  s.startOperation("import-1", "Importing 3 of 10 · about 20 s left")
  s.patchOperation("import-1", {
    detail: "Reading each photo…",
    steps: ["Importing photos", "Preparing photos for editing"],
    stepIndex: 0,
    cancellable: true
  })
}

describe("status slice", () => {
  it("patches a running operation and updates its detail with the label and progress", () => {
    start()
    const s = useAppStore.getState().status
    s.updateOperation("import-1", 30, "Importing 3 of 10", "Now: a.CR2")
    s.patchOperation("import-1", { stepIndex: 1, background: true })
    expect(useAppStore.getState().status.operations[0]).toMatchObject({
      progress: 30,
      label: "Importing 3 of 10",
      detail: "Now: a.CR2",
      stepIndex: 1,
      background: true
    })
    s.patchOperation("missing", { stepIndex: 5 }) // no such job: nothing happens
    expect(useAppStore.getState().status.operations).toHaveLength(1)
  })
})

describe("ActivityPanel", () => {
  it("renders nothing while nothing runs", () => {
    const { container } = render(<ActivityPanel />)
    expect(container.firstChild).toBeNull()
  })

  it("shows the job's label, progress, stage checklist and what is happening", () => {
    start()
    useAppStore.getState().status.updateOperation("import-1", 30)
    render(<ActivityPanel />)
    expect(screen.getByRole("region", { name: "Activity" })).toBeTruthy()
    expect(screen.getAllByText("Importing 3 of 10 · about 20 s left").length).toBeGreaterThan(0)
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("30")
    const steps = screen.getAllByRole("listitem")
    expect(steps.map(li => li.textContent)).toEqual(["Importing photos", "Preparing photos for editing"])
    expect(steps[0].getAttribute("aria-current")).toBe("step")
    expect(screen.getByText("Reading each photo…")).toBeTruthy()
  })

  it("moves the checklist on when the job reaches its next stage", () => {
    start()
    render(<ActivityPanel />)
    act(() => useAppStore.getState().status.patchOperation("import-1", { stepIndex: 1, detail: "Preparing…" }))
    const steps = screen.getAllByRole("listitem")
    expect(steps[0].getAttribute("aria-current")).toBeNull()
    expect(steps[1].getAttribute("aria-current")).toBe("step")
    expect(screen.getByText("Preparing…")).toBeTruthy()
  })

  it("cancels the job from its ✕, and hides or shows the details", () => {
    start()
    const cancel = vi.fn()
    useAppStore.setState(s => {
      s.status.cancelOperation = cancel
    })
    render(<ActivityPanel />)
    fireEvent.click(screen.getByRole("button", { name: /Cancel Importing/ }))
    expect(cancel).toHaveBeenCalledWith("import-1")
    fireEvent.click(screen.getByRole("button", { name: "Hide details" }))
    expect(screen.queryByText("Reading each photo…")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Show details" }))
    expect(screen.getByText("Reading each photo…")).toBeTruthy()
  })

  it("lists every running job and drops a finished one", () => {
    start()
    useAppStore.getState().status.startOperation("prepare-1", "Preparing photos for editing 1 of 4…")
    render(<ActivityPanel />)
    expect(screen.getAllByRole("region").length).toBeGreaterThan(2)
    act(() => useAppStore.getState().status.completeOperation("import-1"))
    expect(screen.queryByText("Reading each photo…")).toBeNull()
    expect(screen.getAllByText("Preparing photos for editing 1 of 4…").length).toBeGreaterThan(0)
  })
})

describe("ActivityPanel failures", () => {
  it("shows a failed job as an alert with its reason until it is dismissed", () => {
    const s = useAppStore.getState().status
    s.startOperation("mask-1", "Detecting subject…")
    s.failOperation("mask-1", "model not installed")
    render(<ActivityPanel />)
    const alert = screen.getByRole("alert", { name: "Detecting subject failed" })
    expect(alert).toHaveTextContent("model not installed")
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }))
    expect(screen.queryByRole("alert")).toBeNull()
    expect(useAppStore.getState().status.operations).toHaveLength(0)
  })
})
