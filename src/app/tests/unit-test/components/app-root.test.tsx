/** The app root: which screen is shown for the store's view, the shell around project screens, lights out, modals. */
import { describe, it, expect, afterEach, beforeEach, vi, mock } from "bun:test"
import { mockModule } from "@/test/mock-module"
import type { ReactNode } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"

const Welcome = () => <p>welcome screen</p>
const Library = () => <p>library screen</p>
let crash = false
const Develop = () => {
  if (crash) throw new Error("develop exploded")
  return <p>develop screen</p>
}
const pages = { welcome: Welcome, library: Library, develop: Develop }
const preload = vi.fn()
const shortcuts = vi.fn()

await mockModule("@/app/router/helpers", () => ({
  routeForView: (view: keyof typeof pages) => ({ page: pages[view] })
}))
await mockModule("@/app/router/layouts/AppShell", () => ({
  AppShell: ({ view, children }: { view: string; children: ReactNode }) => (
    <div data-testid="shell" data-view={view}>
      {children}
    </div>
  )
}))
await mockModule("@/app/router/hooks", () => ({ usePreload: preload }))
await mockModule("@/app/router/layouts/hooks", () => ({ useGlobalShortcuts: shortcuts }))
// Replaced whole: the real ones pull in every feature (route and modal globs).
mock.module("@/app/router", () => ({ AppRouter: ({ children }: { children: ReactNode }) => <>{children}</> }))
mock.module("@/app/modals", () => ({ ModalHost: () => <p>modal host</p> }))
await mockModule("@/shared/components/export-queue", () => ({ ExportQueueSheet: () => null }))
await mockModule("@/shared/components/ActionHud", () => ({ ActionHud: () => null }))
await mockModule("@/shared/components/catalog-ambiguity", () => ({
  CatalogAmbiguityDialog: () => <p>ambiguity dialog</p>
}))

import { useAppStore } from "@/app/stores"
import { resetScreenChange } from "@/app/router/layouts/screen/services/screen-change.service"
import { App } from "../../../App"

const ui = () => useAppStore.getState().ui
const openProject = (view: "library" | "develop") =>
  act(() => {
    useAppStore.setState(s => ({ catalog: { ...s.catalog, projectId: "p1" } }))
    ui().setView(view)
  })

beforeEach(() => {
  crash = false
  preload.mockClear()
  shortcuts.mockClear()
  useAppStore.setState(useAppStore.getInitialState(), true)
  resetScreenChange()
  vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("App", () => {
  it("shows Welcome without a project, outside any project shell, and wires shortcuts and preloading", () => {
    render(<App />)
    expect(screen.getByText("welcome screen")).toBeTruthy()
    expect(screen.queryByTestId("shell")).toBeNull()
    expect(screen.getByText("modal host")).toBeTruthy()
    expect(shortcuts).toHaveBeenCalled()
    expect(preload).toHaveBeenCalled()
  })

  it("shows Welcome when the view says library but no project is open", () => {
    render(<App />)
    act(() => ui().setView("library"))
    expect(screen.getByText("welcome screen")).toBeTruthy()
  })

  it("a project screen waits for the shell with a loader, then shows inside it", async () => {
    render(<App />)
    openProject("library")
    expect(screen.getByRole("status", { name: "Opening workspace" })).toBeTruthy()
    expect(screen.queryByText("library screen")).toBeNull()
    await act(async () => {})
    expect((await screen.findByTestId("shell")).getAttribute("data-view")).toBe("library")
    expect(screen.getByText("library screen")).toBeTruthy()
  })

  it("Develop gets the develop shell, and switching views remounts the chrome with the page", async () => {
    render(<App />)
    openProject("develop")
    await act(async () => {})
    expect((await screen.findByTestId("shell")).getAttribute("data-view")).toBe("develop")
    const first = screen.getByTestId("shell")
    act(() => ui().setView("library"))
    expect(screen.getByTestId("shell").getAttribute("data-view")).toBe("library")
    expect(screen.getByTestId("shell") === first).toBe(false)
  })

  it("a crashing screen shows its error state while the shell stays up", async () => {
    crash = true
    render(<App />)
    openProject("develop")
    await act(async () => {})
    expect(await screen.findByTestId("shell")).toBeTruthy()
    expect(screen.queryByText("develop screen")).toBeNull()
    expect(screen.getByRole("button", { name: /try again/i })).toBeTruthy()
  })

  it("loads the catalog ambiguity dialog only once a project is open", async () => {
    render(<App />)
    expect(screen.queryByText("ambiguity dialog")).toBeNull()
    openProject("library")
    await act(async () => {})
    expect(await screen.findByText("ambiguity dialog")).toBeTruthy()
  })

  describe("lights out", () => {
    it("shows a way back only while the lights are out, and marks the app", () => {
      const { container } = render(<App />)
      const marked = () => container.querySelector("[data-lights-out]")
      expect(marked()).toBeNull()
      expect(screen.queryByRole("button", { name: "Turn the lights back on" })).toBeNull()
      act(() => ui().toggleLightsOut())
      expect(marked()?.getAttribute("data-lights-out")).toBe("true")
      fireEvent.click(screen.getByRole("button", { name: "Turn the lights back on" }))
      expect(ui().lightsOut).toBe(false)
      expect(marked()).toBeNull()
    })
  })
})
