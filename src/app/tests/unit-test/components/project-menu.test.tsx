/** The top bar's project menu: import, sidecars, rename, switch and close project. */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { ImageRecord } from "@/core/entities/image-record"
import type { RecentProject } from "@/core/entities/project-db"
import { waitUntil } from "@/test/wait"

let recents: RecentProject[] = []
let recentsFail = false
let leaveResult: "stay" | "left" = "left"
const writeSidecar = vi.fn(async (_r: ImageRecord) => true)
const refreshRecentCount = vi.fn(async () => {})
const openRecentProject = vi.fn(async (_id: string) => {})
const promptDialog = vi.fn(async (_o: unknown): Promise<string | null> => "Renamed")
await mockModule("@/shared/services/catalog", () => ({
  leaveProject: async () => leaveResult,
  getRecentProjects: async () => {
    if (recentsFail) throw new Error("no registry")
    return recents
  },
  refreshRecentCount,
  writeSidecar
}))
await mockModule("@/features/welcome/services", () => ({ openRecentProject }))
await mockModule("@/shared/components/ui", () => ({ promptDialog }))

import { useAppStore } from "@/app/stores"
import { resetStore } from "@/test/store-test-utils"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import { ProjectMenu } from "../../../router/layouts/navbar/ProjectMenu"

const recent = (id: string, name: string): RecentProject => ({ id, name }) as RecentProject

beforeEach(() => {
  resetStore(["a", "b"])
  useAppStore.setState(s => ({ catalog: { ...s.catalog, projectName: "Holiday" } }))
  recents = []
  recentsFail = false
  leaveResult = "left"
  writeSidecar.mockClear()
  writeSidecar.mockImplementation(async () => true)
  refreshRecentCount.mockClear()
  openRecentProject.mockClear()
  promptDialog.mockClear()
  promptDialog.mockImplementation(async () => "Renamed")
})
afterEach(() => {
  cleanup()
  getSnapshot().forEach(i => dismissToast(i.id))
})

const open = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Holiday, Project menu" }))
  await screen.findByRole("menuitem", { name: /Import photos/ })
  await act(async () => {}) // the recent list resolves after the menu opened
}
const item = (name: RegExp) => screen.getByRole("menuitem", { name })
const setCatalog = (patch: Record<string, unknown>) =>
  act(() => useAppStore.setState(s => ({ catalog: { ...s.catalog, ...patch } })))

describe("ProjectMenu", () => {
  it("names the trigger after the project, or just Project menu without a name", () => {
    render(<ProjectMenu />)
    expect(screen.getByRole("button", { name: "Holiday, Project menu" }).textContent).toContain("Holiday")
    setCatalog({ projectName: "" })
    expect(screen.getByRole("button", { name: "Project menu" })).toBeTruthy()
  })

  it("hides the trigger on a phone in Develop, where only the way back is shown", () => {
    render(<ProjectMenu />)
    const trigger = screen.getByRole("button", { name: "Holiday, Project menu" })
    expect(trigger.className).not.toContain("max-md:hidden")
    act(() => useAppStore.getState().ui.setView("develop"))
    expect(trigger.className).toContain("max-md:hidden")
  })

  it("Import photos opens the import dialog", async () => {
    render(<ProjectMenu />)
    await open()
    fireEvent.click(item(/Import photos/))
    expect(useAppStore.getState().ui.importDialogOpen).toBe(true)
  })

  describe("Write sidecars", () => {
    it("is disabled outside folder-bound projects", async () => {
      render(<ProjectMenu />)
      await open()
      expect(item(/Write Sidecars/).getAttribute("aria-disabled")).toBe("true")
    })

    it("a click on the disabled item neither toasts nor writes anything", async () => {
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Write Sidecars/))
      await act(async () => {})
      expect(getSnapshot()).toHaveLength(0)
      expect(writeSidecar).not.toHaveBeenCalled()
    })

    it("says so when no photo is selected or active", async () => {
      setCatalog({ projectMode: "directory", selectedImageIds: [], activeImageId: null })
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Write Sidecars/))
      await waitUntil(() => expect(getSnapshot()).toHaveLength(1))
      expect(getSnapshot()[0]?.title).toBe("No photos selected")
      expect(writeSidecar).not.toHaveBeenCalled()
    })

    it("writes a sidecar for each selected photo and reports the count", async () => {
      setCatalog({ projectMode: "directory", selectedImageIds: ["a", "b"] })
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Write Sidecars/))
      await waitUntil(() => expect(getSnapshot()).toHaveLength(1))
      expect(writeSidecar.mock.calls.map(c => c[0].id)).toEqual(["a", "b"])
      expect(getSnapshot()[0]?.title).toBe("Sidecars written for 2 photos")
    })

    it("falls back to the active photo when nothing is selected", async () => {
      setCatalog({ projectMode: "directory", selectedImageIds: [], activeImageId: "b" })
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Write Sidecars/))
      await waitUntil(() => expect(getSnapshot()).toHaveLength(1))
      expect(writeSidecar.mock.calls.map(c => c[0].id)).toEqual(["b"])
      expect(getSnapshot()[0]?.title).toBe("Sidecars written for 1 photo")
    })

    it("reports an error when no sidecar could be written", async () => {
      writeSidecar.mockImplementation(async () => false)
      setCatalog({ projectMode: "directory", selectedImageIds: ["a"] })
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Write Sidecars/))
      await waitUntil(() => expect(getSnapshot()).toHaveLength(1))
      expect(getSnapshot()[0]?.title).toBe("No sidecars written")
    })
  })

  describe("Rename project", () => {
    it("renames to the typed name and refreshes the recent list", async () => {
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Rename project/))
      await waitUntil(() => expect(refreshRecentCount).toHaveBeenCalledTimes(1))
      expect(useAppStore.getState().catalog.projectName).toBe("Renamed")
      expect(promptDialog.mock.calls[0]?.[0]).toMatchObject({ title: "Rename project", defaultValue: "Holiday" })
    })

    it("keeps the name when the dialog is cancelled or the name is unchanged", async () => {
      for (const answer of [null, "Holiday"]) {
        promptDialog.mockImplementationOnce(async () => answer)
        const { unmount } = render(<ProjectMenu />)
        await open()
        fireEvent.click(item(/Rename project/))
        await waitUntil(() => expect(promptDialog).toHaveBeenCalled())
        await act(async () => {})
        promptDialog.mockClear()
        unmount()
      }
      expect(useAppStore.getState().catalog.projectName).toBe("Holiday")
      expect(refreshRecentCount).not.toHaveBeenCalled()
    })

    it("is disabled in a read-only project", async () => {
      setCatalog({ readOnly: true })
      render(<ProjectMenu />)
      await open()
      expect(item(/Rename project/).getAttribute("aria-disabled")).toBe("true")
    })
  })

  describe("Switch project", () => {
    it("lists the other recent projects and opens the chosen one", async () => {
      recents = [recent("p1", "Holiday"), recent("p2", "Wedding")]
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Switch project/))
      const other = await screen.findByRole("menuitem", { name: "Wedding" })
      expect(screen.queryByRole("menuitem", { name: "Holiday" })).toBeNull()
      fireEvent.click(other)
      await waitUntil(() => expect(openRecentProject).toHaveBeenCalledWith("p2"))
    })

    it("says there are no other projects when the list is empty or cannot be read", async () => {
      recents = [recent("p1", "Holiday")]
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Switch project/))
      expect(
        (await screen.findByRole("menuitem", { name: "No other projects" })).getAttribute("aria-disabled")
      ).toBe("true")
      cleanup()
      recentsFail = true
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Switch project/))
      expect(await screen.findByRole("menuitem", { name: "No other projects" })).toBeTruthy()
    })
  })

  describe("Close project", () => {
    it("closes the project and returns to Welcome", async () => {
      act(() => useAppStore.getState().ui.setView("library"))
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Close project/))
      await waitUntil(() => expect(useAppStore.getState().ui.view).toBe("welcome"))
      expect(useAppStore.getState().catalog.projectId).toBeNull()
    })

    it("stays when leaving was declined (unsaved work)", async () => {
      leaveResult = "stay"
      act(() => useAppStore.getState().ui.setView("library"))
      render(<ProjectMenu />)
      await open()
      fireEvent.click(item(/Close project/))
      await act(async () => {})
      await act(async () => {})
      expect(useAppStore.getState().ui.view).toBe("library")
      expect(useAppStore.getState().catalog.projectId).toBe("p1")
    })
  })
})
