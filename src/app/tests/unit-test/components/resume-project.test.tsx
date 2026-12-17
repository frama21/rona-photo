/** The screen shown when a folder project's permission lapsed after a refresh. */
import { describe, it, expect, afterEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"

let recents: { id: string; name: string }[] = []
const getRecentProjects = vi.fn(async () => recents)
await mockModule("@/shared/services/catalog/services/project-registry.service", () => ({ getRecentProjects }))

import { ResumeProject } from "../../../router/screens/ResumeProject"

afterEach(() => {
  cleanup()
  recents = []
  getRecentProjects.mockClear()
})

describe("ResumeProject", () => {
  it("shows the generic title until the project is known, then its name", async () => {
    recents = [
      { id: "other", name: "Other" },
      { id: "p1", name: "Wedding" }
    ]
    render(<ResumeProject projectId="p1" busy={false} onResume={() => {}} onCancel={() => {}} />)
    expect(screen.getByRole("heading").textContent).toBe("Resume project")
    await act(async () => {})
    expect(screen.getByRole("heading").textContent).toBe("Wedding")
  })

  it("keeps the generic title when the project is not in the recent list", async () => {
    render(<ResumeProject projectId="gone" busy={false} onResume={() => {}} onCancel={() => {}} />)
    await act(async () => {})
    expect(getRecentProjects).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("heading").textContent).toBe("Resume project")
  })

  it("resume and back call their callbacks", () => {
    const onResume = vi.fn()
    const onCancel = vi.fn()
    render(<ResumeProject projectId="p1" busy={false} onResume={onResume} onCancel={onCancel} />)
    fireEvent.click(screen.getByRole("button", { name: "Allow access and resume" }))
    expect(onResume).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole("button", { name: "Back to projects" }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it("disables both buttons while busy", () => {
    render(<ResumeProject projectId="p1" busy onResume={() => {}} onCancel={() => {}} />)
    expect(screen.getByRole("button", { name: "Allow access and resume" }).hasAttribute("disabled")).toBe(true)
    expect(screen.getByRole("button", { name: "Back to projects" }).hasAttribute("disabled")).toBe(true)
  })

  it("does not set the name after unmount", async () => {
    let resolve: (v: typeof recents) => void = () => {}
    getRecentProjects.mockImplementationOnce(() => new Promise(r => (resolve = r)))
    const { unmount } = render(
      <ResumeProject projectId="p1" busy={false} onResume={() => {}} onCancel={() => {}} />
    )
    unmount()
    resolve([{ id: "p1", name: "Late" }])
    await new Promise(r => setTimeout(r, 0))
    expect(document.body.textContent).toBe("")
  })
})
