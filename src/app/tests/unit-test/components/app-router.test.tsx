/** AppRouter: the route switch, and the gate that restores (or asks to resume) the URL's project at boot. */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetModules } from "@/test/modules"
import { StrictMode } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { RestoreResult } from "@/app/router/types"

let restore: Promise<RestoreResult> = Promise.resolve("ok")
const restoreProject = vi.fn((_id: string) => restore)
const applyLocation = vi.fn()
const resumeRouteSync = vi.fn()
const openProject = vi.fn(async (_id: string) => true)
const Welcome = () => <p>welcome page</p>

await mockModule("@/app/router/constants", () => ({
  ROUTES: [{ path: "/welcome", view: "welcome", page: Welcome }]
}))
await mockModule("@/app/router/helpers", () => ({ restoreProject }))
await mockModule("@/app/router/services", () => ({ applyLocation, resumeRouteSync }))
await mockModule("@/shared/services/catalog", () => ({ openProject }))
await mockModule("@/shared/services/catalog/services/project-registry.service", () => ({
  getRecentProjects: async () => []
}))

/** A fresh module graph: the gate remembers its boot restore per page load. */
async function load() {
  resetModules()
  // The reset also forgot the English catalogue the test setup registered.
  const { registerCatalogues, setLocale } = await import("@/shared/i18n")
  const { i18nSetup } = await import("@/app/i18n")
  registerCatalogues(i18nSetup)
  await setLocale("en")
  const { AppRouter } = await import("../../../router")
  const { useAppStore } = await import("@/app/stores")
  const { getSnapshot, dismissToast } = await import("@/shared/components/ui/services/toast.service")
  return { AppRouter, useAppStore, getSnapshot, dismissToast }
}
const goTo = (path: string) => window.history.pushState({}, "", path)
const screenText = () => screen.queryByText("the screen")
const App = ({ AppRouter }: { AppRouter: Awaited<ReturnType<typeof load>>["AppRouter"] }) => (
  <AppRouter>
    <p>the screen</p>
  </AppRouter>
)

beforeEach(() => {
  restore = Promise.resolve("ok")
  restoreProject.mockClear()
  applyLocation.mockClear()
  resumeRouteSync.mockClear()
  openProject.mockClear()
  openProject.mockImplementation(async () => true)
})
afterEach(() => {
  cleanup()
  goTo("/")
})

describe("AppRouter routes", () => {
  it("shows the screen on /welcome", async () => {
    const { AppRouter } = await load()
    goTo("/welcome")
    render(<App AppRouter={AppRouter} />)
    expect(screenText()).not.toBeNull()
    expect(restoreProject).not.toHaveBeenCalled()
  })

  it("sends any unknown address to /welcome", async () => {
    const { AppRouter } = await load()
    goTo("/nowhere/at/all")
    render(<App AppRouter={AppRouter} />)
    expect(window.location.pathname).toBe("/welcome")
    expect(screenText()).not.toBeNull()
  })

  it("sends a project address that does not parse to /welcome", async () => {
    const { AppRouter } = await load()
    goTo("/p/p1/settings")
    render(<App AppRouter={AppRouter} />)
    expect(window.location.pathname).toBe("/welcome")
  })

  it("shows a project address at once when that project is already open", async () => {
    const { AppRouter, useAppStore } = await load()
    useAppStore.setState(s => ({ catalog: { ...s.catalog, projectId: "p1" } }))
    goTo("/p/p1/library")
    render(<App AppRouter={AppRouter} />)
    expect(screenText()).not.toBeNull()
    expect(restoreProject).not.toHaveBeenCalled()
  })
})

describe("project gate: restoring at boot", () => {
  it("shows a loader while the project restores, then lands on the URL's screen", async () => {
    const { AppRouter } = await load()
    let done: (r: RestoreResult) => void = () => {}
    restore = new Promise(r => (done = r))
    goTo("/p/p1/develop/img%201")
    render(<App AppRouter={AppRouter} />)
    expect(screen.getByRole("status", { name: "Opening workspace" })).toBeTruthy()
    expect(screenText()).toBeNull()
    await act(async () => done("ok"))
    expect(screenText()).not.toBeNull()
    expect(restoreProject).toHaveBeenCalledWith("p1")
    expect(applyLocation.mock.calls[0]?.[1]).toEqual({ kind: "develop", projectId: "p1", imageId: "img 1" })
    expect(resumeRouteSync).toHaveBeenCalledTimes(1)
  })

  it("restores once for StrictMode's double-mounted effects", async () => {
    const { AppRouter } = await load()
    goTo("/p/p1/library")
    render(
      <StrictMode>
        <App AppRouter={AppRouter} />
      </StrictMode>
    )
    await act(async () => {})
    expect(restoreProject).toHaveBeenCalledTimes(1)
    expect(screenText()).not.toBeNull()
  })

  it("an unknown project is toasted and the screen (Welcome) is shown without applying the URL", async () => {
    const { AppRouter, getSnapshot } = await load()
    restore = Promise.resolve("not-found")
    goTo("/p/gone/library")
    render(<App AppRouter={AppRouter} />)
    await act(async () => {})
    expect(getSnapshot().map(i => i.title)).toEqual(["Project could not be opened"])
    expect(applyLocation).not.toHaveBeenCalled()
    expect(resumeRouteSync).toHaveBeenCalledTimes(1)
    expect(screenText()).not.toBeNull()
  })

  it("a restore that throws is treated like an unknown project", async () => {
    const { AppRouter, getSnapshot } = await load()
    restore = Promise.reject(new Error("storage gone"))
    goTo("/p/p1/library")
    render(<App AppRouter={AppRouter} />)
    await act(async () => {})
    expect(getSnapshot().map(i => i.title)).toEqual(["Project could not be opened"])
    expect(screenText()).not.toBeNull()
  })

  it("does nothing with a result that arrives after the gate was left", async () => {
    const { AppRouter } = await load()
    let done: (r: RestoreResult) => void = () => {}
    restore = new Promise(r => (done = r))
    goTo("/p/p1/library")
    const { unmount } = render(<App AppRouter={AppRouter} />)
    unmount()
    await act(async () => done("ok"))
    expect(applyLocation).not.toHaveBeenCalled()
    expect(resumeRouteSync).not.toHaveBeenCalled()
  })

  it("only the boot URL's project is restored: another project's URL later goes straight on", async () => {
    const { AppRouter } = await load()
    goTo("/p/p1/library")
    const first = render(<App AppRouter={AppRouter} />)
    await act(async () => {})
    first.unmount()
    resumeRouteSync.mockClear()
    restoreProject.mockClear()
    goTo("/p/p2/library")
    render(<App AppRouter={AppRouter} />)
    await act(async () => {})
    expect(restoreProject).not.toHaveBeenCalled()
    expect(resumeRouteSync).toHaveBeenCalledTimes(1)
    expect(screenText()).not.toBeNull()
  })
})

describe("project gate: a folder project that needs a click", () => {
  const needsPermission = async () => {
    const mod = await load()
    restore = Promise.resolve("needs-permission")
    goTo("/p/p1/library")
    render(<App AppRouter={mod.AppRouter} />)
    await act(async () => {})
    return mod
  }

  it("asks the user to resume and keeps the screen back until they do", async () => {
    await needsPermission()
    expect(screen.getByRole("button", { name: "Allow access and resume" })).toBeTruthy()
    expect(screenText()).toBeNull()
    expect(resumeRouteSync).not.toHaveBeenCalled()
  })

  it("Allow access opens the project from the click and lands on the URL's screen", async () => {
    await needsPermission()
    fireEvent.click(screen.getByRole("button", { name: "Allow access and resume" }))
    await act(async () => {})
    expect(openProject).toHaveBeenCalledWith("p1")
    expect(applyLocation.mock.calls[0]?.[1]).toMatchObject({ kind: "library", projectId: "p1" })
    expect(screenText()).not.toBeNull()
  })

  it("disables the buttons while the project is opening", async () => {
    await needsPermission()
    let finish: (ok: boolean) => void = () => {}
    openProject.mockImplementationOnce(() => new Promise(r => (finish = r)))
    fireEvent.click(screen.getByRole("button", { name: "Allow access and resume" }))
    await act(async () => {})
    expect(screen.getByRole("button", { name: "Back to projects" }).hasAttribute("disabled")).toBe(true)
    await act(async () => finish(true))
    expect(screenText()).not.toBeNull()
  })

  it("a refused open is toasted and the screen is shown", async () => {
    const { getSnapshot } = await needsPermission()
    openProject.mockImplementationOnce(async () => false)
    fireEvent.click(screen.getByRole("button", { name: "Allow access and resume" }))
    await act(async () => {})
    expect(getSnapshot().map(i => i.title)).toEqual(["Project could not be opened"])
    expect(applyLocation).not.toHaveBeenCalled()
    expect(screenText()).not.toBeNull()
  })

  it("an open that throws shows the reason in a toast", async () => {
    const { getSnapshot } = await needsPermission()
    openProject.mockImplementationOnce(async () => {
      throw new Error("permission denied")
    })
    fireEvent.click(screen.getByRole("button", { name: "Allow access and resume" }))
    await act(async () => {})
    const toasts = getSnapshot()
    expect(toasts.map(i => i.title)).toContain("Failed to open project")
    expect(toasts.find(i => i.title === "Failed to open project")?.description).toBe("permission denied")
    expect(screenText()).not.toBeNull()
  })

  it("Back to projects gives up on the project and shows the screen", async () => {
    await needsPermission()
    fireEvent.click(screen.getByRole("button", { name: "Back to projects" }))
    expect(screenText()).not.toBeNull()
    expect(resumeRouteSync).toHaveBeenCalledTimes(1)
    expect(openProject).not.toHaveBeenCalled()
  })
})
