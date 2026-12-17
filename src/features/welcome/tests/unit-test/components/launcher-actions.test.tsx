/** The launcher frame and its pieces: Open folder, New project (name prompt), busy line and import progress. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { useAppStore } from "@/app/stores"

const openFolderProject = vi.fn(async () => undefined)
const createBrowserProject = vi.fn(async (_name: string) => undefined)
await mockModule("@/features/welcome/services", () => ({ openFolderProject, createBrowserProject }))

const { BusyIndicator } = await import("../../../components/BusyIndicator")
const { ImportProgress } = await import("../../../components/ImportProgress")
const { LauncherFrame } = await import("../../../components/LauncherFrame")
const { NewProjectAction } = await import("../../../components/NewProjectAction")
const { NewProjectForm } = await import("../../../components/NewProjectForm")
const { OpenFolderAction } = await import("../../../components/OpenFolderAction")
const { useWelcomeStore } = await import("../../../stores")

/** Pretends the browser can (or cannot) open folders. */
const withFolderAccess = (on: boolean) => stubGlobal("showDirectoryPicker", on ? () => undefined : undefined)

beforeEach(() => {
  openFolderProject.mockClear()
  createBrowserProject.mockClear()
  useWelcomeStore.setState({ busy: false })
  useAppStore.setState(s => ({ status: { ...s.status, operations: [] } }))
})

afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("BusyIndicator", () => {
  it("shows nothing while idle and the opening line while busy", () => {
    render(<BusyIndicator />)
    expect(screen.queryByRole("status")).toBeNull()
    act(() => useWelcomeStore.setState({ busy: true }))
    expect(screen.getByRole("status").textContent).toBe("Opening project…")
    act(() => useWelcomeStore.setState({ busy: false }))
    expect(screen.queryByRole("status")).toBeNull()
  })
})

describe("ImportProgress", () => {
  const op = (state: "running" | "done", progress: number) => ({
    id: "imp",
    label: "Importing 12 photos",
    progress,
    state
  })

  it("renders nothing without a running operation", () => {
    useAppStore.setState(s => ({ status: { ...s.status, operations: [op("done", 100)] } }))
    const { container } = render(<ImportProgress />)
    expect(container.firstChild).toBeNull()
  })

  it("shows the running label with a progress bar", () => {
    useAppStore.setState(s => ({ status: { ...s.status, operations: [op("running", 40)] } }))
    render(<ImportProgress />)
    expect(screen.getByText("Importing 12 photos")).toBeInTheDocument()
    expect(screen.getByRole("progressbar", { name: "Importing 12 photos" }).getAttribute("aria-valuenow")).toBe(
      "40"
    )
  })

  it("omits the bar while the progress is unknown", () => {
    useAppStore.setState(s => ({ status: { ...s.status, operations: [op("running", -1)] } }))
    render(<ImportProgress />)
    expect(screen.getByText("Importing 12 photos")).toBeInTheDocument()
    expect(screen.queryByRole("progressbar")).toBeNull()
  })
})

describe("OpenFolderAction", () => {
  it("is hidden where the browser cannot open folders", () => {
    withFolderAccess(false)
    const { container } = render(<OpenFolderAction />)
    expect(container.firstChild).toBeNull()
  })

  it("opens a folder project on click and is disabled while busy", () => {
    withFolderAccess(true)
    render(<OpenFolderAction />)
    fireEvent.click(screen.getByRole("button", { name: "Open folder" }))
    expect(openFolderProject).toHaveBeenCalledTimes(1)
    act(() => useWelcomeStore.setState({ busy: true }))
    expect(screen.getByRole("button", { name: "Open folder" }).hasAttribute("disabled")).toBe(true)
  })
})

describe("NewProjectAction", () => {
  it("asks to open the name prompt and reports whether it is expanded", () => {
    const onOpen = vi.fn()
    const { rerender } = render(<NewProjectAction expanded={false} onOpen={onOpen} />)
    const button = screen.getByRole("button", { name: "New project" })
    expect(button.getAttribute("aria-expanded")).toBe("false")
    fireEvent.click(button)
    expect(onOpen).toHaveBeenCalledTimes(1)
    rerender(<NewProjectAction expanded primary onOpen={onOpen} />)
    expect(screen.getByRole("button", { name: "New project" }).getAttribute("aria-expanded")).toBe("true")
  })

  it("is disabled while busy", () => {
    useWelcomeStore.setState({ busy: true })
    render(<NewProjectAction expanded={false} onOpen={() => undefined} />)
    expect(screen.getByRole("button", { name: "New project" }).hasAttribute("disabled")).toBe(true)
  })
})

describe("NewProjectForm", () => {
  it("starts focused with a default name and creates the project on submit", () => {
    render(<NewProjectForm onCancel={() => undefined} />)
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Project name" })
    expect(input.value).toBe("My Photos")
    expect(document.activeElement === input).toBe(true)
    fireEvent.change(input, { target: { value: "Holiday" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))
    expect(createBrowserProject).toHaveBeenCalledWith("Holiday")
  })

  it("submits with Enter, cancels on Cancel and locks Create while busy", () => {
    const onCancel = vi.fn()
    render(<NewProjectForm onCancel={onCancel} />)
    fireEvent.submit(screen.getByRole("textbox", { name: "Project name" }))
    expect(createBrowserProject).toHaveBeenCalledWith("My Photos")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    act(() => useWelcomeStore.setState({ busy: true }))
    expect(screen.getByRole("button", { name: "Create" }).hasAttribute("disabled")).toBe(true)
  })
})

describe("LauncherFrame", () => {
  it("offers both actions and the hint where folders can be opened", () => {
    withFolderAccess(true)
    const { container } = render(<LauncherFrame className="extra" />)
    expect(screen.getByRole("button", { name: "Open folder" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "New project" })).toBeInTheDocument()
    expect(container.firstElementChild?.className).toContain("cursor-pointer")
    expect(container.firstElementChild?.className).toContain("extra")
    expect(container.querySelector("p")).not.toBeNull()
  })

  it("runs Open folder when the bare frame is clicked, but not from its buttons' own area while busy", () => {
    withFolderAccess(true)
    const { container } = render(<LauncherFrame />)
    fireEvent.click(container.firstElementChild!)
    expect(openFolderProject).toHaveBeenCalledTimes(1)
    act(() => useWelcomeStore.setState({ busy: true }))
    fireEvent.click(container.firstElementChild!)
    expect(openFolderProject).toHaveBeenCalledTimes(1)
  })

  it("ignores a click that lands on a button (it does its own thing)", () => {
    withFolderAccess(true)
    render(<LauncherFrame />)
    fireEvent.click(screen.getByRole("button", { name: "New project" }))
    expect(openFolderProject).not.toHaveBeenCalled()
  })

  it("opens the name row from New project and closes it on Cancel", () => {
    withFolderAccess(true)
    render(<LauncherFrame />)
    expect(screen.queryByRole("textbox", { name: "Project name" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "New project" }))
    expect(screen.getByRole("textbox", { name: "Project name" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "New project" }).getAttribute("aria-expanded")).toBe("true")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.queryByRole("textbox", { name: "Project name" })).toBeNull()
  })

  it("without folder access has only New project, as the main action, and a bare click does nothing", () => {
    withFolderAccess(false)
    const { container } = render(<LauncherFrame />)
    expect(screen.queryByRole("button", { name: "Open folder" })).toBeNull()
    expect(container.firstElementChild?.className).not.toContain("cursor-pointer")
    expect(container.querySelector("p")).toBeNull()
    fireEvent.click(container.firstElementChild!)
    expect(openFolderProject).not.toHaveBeenCalled()
  })
})
