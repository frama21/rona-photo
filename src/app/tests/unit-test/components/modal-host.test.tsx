/** ModalHost renders the discovered modal modules, each lazily and only while open (ADR-0020). */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { mock } from "bun:test"
import { lazy, type ComponentType } from "react"
import { act, cleanup, render, screen } from "@testing-library/react"
import { waitUntil } from "@/test/wait"
import type { ModalEntry } from "@/app/stores"

const lazyOf = (C: ComponentType) => lazy(async () => ({ default: C }))
const preloadExport = vi.fn(async () => {})
const preloadImport = vi.fn(async () => {})
const ImportPage = () => <p>import dialog</p>
const ExportPage = () => <p>export dialog</p>
const Crashing = (): never => {
  throw new Error("modal chunk exploded")
}
const MODALS: ModalEntry[] = [
  { id: "import", page: lazyOf(ImportPage), preload: preloadImport },
  { id: "export", page: lazyOf(ExportPage), keepMounted: true, preload: preloadExport },
  { id: "diagnostics", page: lazyOf(Crashing), keepMounted: true },
  { id: "shortcuts-help", page: lazyOf(ImportPage), keepMounted: true }
]
mock.module("@/app/modals/constants", () => ({ MODALS }))

import { useAppStore } from "@/app/stores"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import { ModalHost } from "../../../modals"

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  preloadExport.mockClear()
  preloadImport.mockClear()
  vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  getSnapshot().forEach(i => dismissToast(i.id))
  vi.restoreAllMocks()
})

describe("ModalHost", () => {
  it("renders nothing until a modal is opened, then loads that modal's page", async () => {
    const { container } = render(<ModalHost />)
    expect(container.textContent).toBe("")
    act(() => useAppStore.getState().ui.openModal("import"))
    await waitUntil(() => expect(screen.getByText("import dialog")).toBeTruthy())
  })

  it("unmounts a plain modal when it closes", async () => {
    render(<ModalHost />)
    act(() => useAppStore.getState().ui.openModal("import"))
    await waitUntil(() => expect(screen.getByText("import dialog")).toBeTruthy())
    act(() => useAppStore.getState().ui.closeModal("import"))
    expect(screen.queryByText("import dialog")).toBeNull()
  })

  it("keeps a keepMounted modal mounted after it closes so it can animate out", async () => {
    render(<ModalHost />)
    act(() => useAppStore.getState().ui.openModal("export"))
    await waitUntil(() => expect(screen.getByText("export dialog")).toBeTruthy())
    act(() => useAppStore.getState().ui.closeModal("export"))
    expect(screen.getByText("export dialog")).toBeTruthy()
  })

  it("preloads only the keepMounted modals once a project is open", () => {
    render(<ModalHost />)
    expect(preloadExport).not.toHaveBeenCalled()
    act(() => useAppStore.setState(s => ({ catalog: { ...s.catalog, projectId: "p1" } })))
    expect(preloadExport).toHaveBeenCalledTimes(1)
    expect(preloadImport).not.toHaveBeenCalled()
  })

  it("a modal that crashes is toasted and skipped, the others keep rendering", async () => {
    render(
      <>
        <p>app still here</p>
        <ModalHost />
      </>
    )
    act(() => {
      useAppStore.getState().ui.openModal("diagnostics")
      useAppStore.getState().ui.openModal("shortcuts-help")
    })
    await waitUntil(() => expect(getSnapshot().map(i => i.description)).toEqual(["modal chunk exploded"]))
    expect(screen.getByText("app still here")).toBeTruthy()
    expect(screen.getByText("import dialog")).toBeTruthy()
  })
})
