import { describe, it, expect, vi, beforeEach } from "vitest"
import { useAppStore } from "@/app/stores"
import { createUpdateController } from "../../services/update-controller.service"

const setProject = (projectId: string | null) =>
  useAppStore.setState(s => ({ catalog: { ...s.catalog, projectId } }))

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe("update controller (SRS-PWA-002, TC-125)", () => {
  it("applies at once when no project is open", () => {
    const apply = vi.fn()
    createUpdateController(useAppStore, apply).onNeedRefresh()
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it("never applies while a project is open: it shows the notice and waits", () => {
    setProject("p1")
    const apply = vi.fn()
    createUpdateController(useAppStore, apply).onNeedRefresh()
    expect(apply).not.toHaveBeenCalled()
    expect(useAppStore.getState().ui.updateReady).toBe(true)
  })

  it("applies when the user presses Reload, or when the project is closed", () => {
    setProject("p1")
    const apply = vi.fn()
    createUpdateController(useAppStore, apply).onNeedRefresh()
    useAppStore.getState().ui.requestUpdateApply()
    expect(apply).toHaveBeenCalledTimes(1)

    useAppStore.setState(useAppStore.getInitialState(), true)
    setProject("p2")
    const again = vi.fn()
    createUpdateController(useAppStore, again).onNeedRefresh()
    setProject(null)
    expect(again).toHaveBeenCalledTimes(1)
  })

  it("applies only once", () => {
    const apply = vi.fn()
    const c = createUpdateController(useAppStore, apply)
    c.onNeedRefresh()
    c.onNeedRefresh()
    setProject(null)
    expect(apply).toHaveBeenCalledTimes(1)
  })
})
