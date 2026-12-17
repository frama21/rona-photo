/** The Welcome screen: hero, top bar, footer, drop overlay, recent projects and the page that composes them. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { mockModule, mocked } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import type { RecentProject } from "@/core/entities/project-db"
import { useAppStore } from "@/app/stores"
import { APP_VERSION, REPO_URL } from "@/app/config"
import { makeImageRecord } from "@/test/factories"

const getRecentProjects = vi.fn<() => Promise<RecentProject[]>>(async () => [])
await mockModule("@/shared/services/catalog/services/project-registry.service", () => ({ getRecentProjects }))
await mockModule("@/features/welcome/services", () => ({
  openFolderProject: vi.fn(async () => {}),
  createBrowserProject: vi.fn(async () => {}),
  openRecentProject: vi.fn(async () => {}),
  renameRecentProject: vi.fn(async () => {}),
  deleteRecentProject: vi.fn(async () => {}),
  dropPhotosAsProject: vi.fn(async () => {})
}))

const { PrivacyNote } = await import("@/features/welcome/components/PrivacyNote")
const { RecentProjectItem } = await import("@/features/welcome/components/RecentProjectItem")
const { RecentProjects } = await import("@/features/welcome/components/RecentProjects")
const { WelcomeDropTarget } = await import("@/features/welcome/components/WelcomeDropTarget")
const { WelcomeFooter } = await import("@/features/welcome/components/WelcomeFooter")
const { WelcomeHero } = await import("@/features/welcome/components/WelcomeHero")
const { WelcomeLauncher } = await import("@/features/welcome/components/WelcomeLauncher")
const { WelcomeMain } = await import("@/features/welcome/components/WelcomeMain")
const { WelcomeTopBar } = await import("@/features/welcome/components/WelcomeTopBar")
const { WelcomePage } = await import("@/features/welcome/pages/WelcomePage")
const { useWelcomeStore } = await import("@/features/welcome/stores")
const services = await import("@/features/welcome/services")
const { TooltipProvider } = await import("@/shared/components/ui")

const project = (over: Partial<RecentProject> = {}): RecentProject => ({
  id: "p-1",
  name: "Holiday",
  mode: "opfs",
  imageCount: 12,
  lastOpenedAt: new Date().toISOString(),
  ...over
})

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useWelcomeStore.setState({ busy: false, recents: [], recentsLoaded: false })
  getRecentProjects.mockClear()
  getRecentProjects.mockResolvedValue([])
  for (const fn of Object.values(services)) mocked(fn as () => void).mockClear()
})

afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("PrivacyNote", () => {
  it("states that photos never leave the device", () => {
    render(<PrivacyNote />)
    expect(screen.getByText("Your photos never leave this device.")).toBeInTheDocument()
  })
})

describe("WelcomeHero", () => {
  it("leads with the folder title where the browser can open folders", () => {
    stubGlobal("showDirectoryPicker", () => {})
    render(<WelcomeHero />)
    const withFolder = screen.getByRole("heading", { level: 1 }).textContent
    cleanup()
    unstubAllGlobals()
    stubGlobal("showDirectoryPicker", undefined)
    render(<WelcomeHero className="extra" />)
    const without = screen.getByRole("heading", { level: 1 }).textContent
    expect(withFolder).not.toBe(without)
    expect(without).toContain("RONA")
  })
})

describe("WelcomeMain", () => {
  it("is the main landmark that the skip link targets", () => {
    render(
      <WelcomeMain>
        <p>inside</p>
      </WelcomeMain>
    )
    const main = screen.getByRole("main", { name: "Welcome" })
    expect(main.id).toBe("main-content")
    expect(within(main).getByText("inside")).toBeInTheDocument()
  })
})

describe("WelcomeTopBar", () => {
  const renderBar = () =>
    render(
      <TooltipProvider>
        <WelcomeTopBar />
      </TooltipProvider>
    )

  it("links to the repository in a new tab", () => {
    renderBar()
    const link = screen.getByRole("link", { name: "GitHub" })
    expect(link.getAttribute("href")).toBe(REPO_URL)
    expect(link.getAttribute("target")).toBe("_blank")
    expect(link.getAttribute("rel")).toBe("noopener noreferrer")
  })

  it("opens Settings on Shortcuts from the help button", () => {
    renderBar()
    fireEvent.click(screen.getByRole("button", { name: "Keyboard shortcuts" }))
    const { ui } = useAppStore.getState()
    expect(ui.settingsOpen).toBe(true)
    expect(ui.settingsSection).toBe("shortcuts")
  })

  it("opens Settings from the settings button", () => {
    renderBar()
    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
    const { ui } = useAppStore.getState()
    expect(ui.settingsOpen).toBe(true)
    expect(ui.settingsSection).toBe("about")
  })
})

describe("WelcomeFooter", () => {
  it("shows the privacy note and the version, and About opens Settings on About", () => {
    useAppStore.getState().ui.setSettingsSection("shortcuts")
    render(<WelcomeFooter />)
    expect(screen.getByText("Your photos never leave this device.")).toBeInTheDocument()
    expect(screen.getByText(`v${APP_VERSION}`)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "About" }))
    const { ui } = useAppStore.getState()
    expect(ui.settingsOpen).toBe(true)
    expect(ui.settingsSection).toBe("about")
  })
})

describe("WelcomeDropTarget", () => {
  const drag = (type: string, types: string[], items: unknown[] = []) => {
    const event = new Event(type, { cancelable: true })
    Object.defineProperty(event, "dataTransfer", { value: { types, items } })
    act(() => void window.dispatchEvent(event))
  }

  it("shows the drop overlay only while files are dragged over the window", () => {
    render(<WelcomeDropTarget />)
    expect(document.body.textContent).not.toContain("Drop photos")
    drag("dragenter", ["Files"])
    expect(document.body.textContent).toContain("Drop photos to start a project")
    drag("dragleave", ["Files"])
    expect(document.body.textContent).not.toContain("Drop photos")
  })

  it("starts a project from what was dropped", () => {
    render(<WelcomeDropTarget />)
    const file = new File(["x"], "a.jpg")
    drag("dragenter", ["Files"])
    drag("drop", ["Files"], [{ kind: "file", getAsFile: () => file, webkitGetAsEntry: () => null }])
    expect(services.dropPhotosAsProject).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).not.toContain("Drop photos")
  })
})

describe("RecentProjects", () => {
  it("shows a placeholder until the list is read, and nothing when it is empty", async () => {
    const { container } = render(<RecentProjects className="x" />)
    expect(container.querySelector("[aria-hidden='true']")).not.toBeNull()
    expect(getRecentProjects).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(useWelcomeStore.getState().recentsLoaded).toBe(true))
    expect(container.firstChild).toBeNull()
  })

  it("lists the stored projects after the first read", async () => {
    getRecentProjects.mockResolvedValue([project(), project({ id: "p-2", name: "City" })])
    render(
      <TooltipProvider>
        <RecentProjects />
      </TooltipProvider>
    )
    const section = await screen.findByRole("region", { name: "Recent projects" })
    expect(within(section).getAllByRole("listitem")).toHaveLength(2)
    expect(within(section).getByText("City")).toBeInTheDocument()
  })

  it("ends in an empty state when the read fails", async () => {
    getRecentProjects.mockRejectedValue(new Error("no storage"))
    const { container } = render(<RecentProjects />)
    await waitFor(() => expect(useWelcomeStore.getState().recentsLoaded).toBe(true))
    expect(container.firstChild).toBeNull()
  })
})

describe("RecentProjectItem", () => {
  const renderItem = (p = project()) =>
    render(
      <TooltipProvider>
        <ul>
          <RecentProjectItem project={p} />
        </ul>
      </TooltipProvider>
    )

  it("opens the project on click and shows its stored photo count", () => {
    renderItem()
    expect(screen.getByText(/12 photos/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /^Holiday/ }))
    expect(services.openRecentProject).toHaveBeenCalledWith("p-1")
  })

  it("uses the live photo count while the project is the open one", () => {
    useAppStore.getState().catalog.setProject({
      id: "p-1",
      name: "Holiday",
      mode: "opfs",
      settings: { mode: "opfs", previewResolution: 1920, writeSidecars: true },
      createdAt: "2026-01-01T00:00:00.000Z",
      images: [makeImageRecord("a"), makeImageRecord("b")],
      collections: [],
      smartCollections: [],
      presets: [],
      exportPresets: [],
      thumbSigs: {}
    })
    renderItem()
    expect(screen.getByText(/2 photos/)).toBeInTheDocument()
  })

  it("disables opening while a project action is running", () => {
    useWelcomeStore.setState({ busy: true })
    renderItem()
    expect((screen.getByRole("button", { name: /^Holiday/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("renames from the actions menu", async () => {
    const p = project()
    renderItem(p)
    fireEvent.click(screen.getByRole("button", { name: "Actions for Holiday" }))
    fireEvent.click(await screen.findByRole("menuitem", { name: /Rename/ }))
    expect(services.renameRecentProject).toHaveBeenCalledWith(p)
  })

  it("deletes from the actions menu", async () => {
    const p = project()
    renderItem(p)
    fireEvent.click(screen.getByRole("button", { name: "Actions for Holiday" }))
    fireEvent.click(await screen.findByRole("menuitem", { name: /Delete/ }))
    expect(services.deleteRecentProject).toHaveBeenCalledWith(p)
  })
})

describe("WelcomeLauncher and WelcomePage", () => {
  it("composes the hero, the launcher frame and the loaded recents", async () => {
    stubGlobal("showDirectoryPicker", () => {})
    getRecentProjects.mockResolvedValue([project()])
    render(<WelcomeLauncher />)
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Open folder" })).toBeInTheDocument()
    expect(await screen.findByRole("region", { name: "Recent projects" })).toBeInTheDocument()
  })

  it("renders the whole page, with the running import and the busy line", async () => {
    useWelcomeStore.setState({ busy: true })
    useAppStore.getState().status.startOperation("import", "Importing 3 photos")
    render(<WelcomePage />)
    expect(screen.getByRole("main", { name: "Welcome" })).toBeInTheDocument()
    expect(screen.getByText("Opening project…")).toBeInTheDocument()
    expect(screen.getByText("Importing 3 photos")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "GitHub" })).toBeInTheDocument()
    await act(async () => {})
  })
})
