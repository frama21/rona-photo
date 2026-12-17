/** Path routing (SRS-ARC-011, ADR-0020): typed paths, store ⇄ URL sync, Back closes an overlay first, boot restore. */
import { describe, it, expect, beforeEach, afterEach, vi } from "bun:test"
import { mockModule, mocked } from "@/test/mock-module"
import { resetStore } from "../../../../test/store-test-utils"
import { on } from "@/shared/events"
import { parseLocation, pathOf, paths } from "@/app/router/paths"
import {
  locationOf,
  pauseRouteSync,
  resumeRouteSync,
  startRouteSync
} from "@/app/router/services/route-sync.service"

await mockModule("@/core/storage/helpers/filesystem-api.helpers", async importOriginal => ({
  ...importOriginal,
  loadDirectoryHandle: vi.fn()
}))
await mockModule("@/shared/services/catalog", async importOriginal => ({
  ...importOriginal,
  openProject: vi.fn()
}))

describe("paths", () => {
  it("round-trip every location, with ids encoded", () => {
    for (const loc of [
      { kind: "welcome" },
      { kind: "library", projectId: "p 1", compare: false },
      { kind: "library", projectId: "p1", compare: true },
      { kind: "develop", projectId: "p1", imageId: "a/b" }
    ] as const) {
      const url = new URL(pathOf(loc), "http://x")
      expect(parseLocation(url.pathname, url.search)).toEqual(loc)
    }
    expect(paths.develop("p1", "a/b")).toBe("/p/p1/develop/a%2Fb")
  })

  it("rejects unknown and malformed paths", () => {
    expect(parseLocation("/")).toBeNull()
    expect(parseLocation("/p/p1")).toBeNull()
    expect(parseLocation("/p/p1/develop")).toBeNull()
    expect(parseLocation("/p/%E0%A4%A/library")).toBeNull()
  })
})

describe("route sync", () => {
  let store: ReturnType<typeof resetStore>
  let stop: () => void
  const s = () => store.getState()
  const url = () => window.location.pathname + window.location.search
  /** What the browser does on Back/Forward: the entry changes, then `popstate` fires. */
  const pop = (path: string) => {
    window.history.replaceState(null, "", path)
    window.dispatchEvent(new PopStateEvent("popstate"))
  }

  beforeEach(() => {
    store = resetStore(["a", "b", "c"])
    s().ui.setView("library")
    window.history.replaceState(null, "", paths.library("p1"))
    stop = startRouteSync(store)
    resumeRouteSync() // the test store is already open, as after a boot restore
  })
  afterEach(() => stop())

  it("mirrors screen changes into the URL", () => {
    s().catalog.focusImage("a")
    s().ui.setView("develop")
    expect(url()).toBe("/p/p1/develop/a")
    s().ui.setView("library")
    expect(url()).toBe("/p/p1/library")
  })

  it("switching photos in Develop replaces the entry instead of adding one", () => {
    s().catalog.focusImage("a")
    s().ui.setView("develop")
    const length = window.history.length
    s().catalog.focusImage("b")
    expect(url()).toBe("/p/p1/develop/b")
    expect(window.history).toHaveLength(length)
  })

  it("Back and Forward move between screens, and a photo URL opens that photo", () => {
    s().catalog.focusImage("a")
    s().ui.setView("develop")
    pop("/p/p1/library")
    expect(s().ui.view).toBe("library")
    pop("/p/p1/develop/c")
    expect(s().ui.view).toBe("develop")
    expect(s().catalog.activeImageId).toBe("c")
  })

  it("Back closes an open overlay first and keeps the screen", () => {
    s().catalog.focusImage("a")
    s().ui.setView("develop")
    s().ui.setExportDialogOpen(true)
    s().ui.setSettingsOpen(true)
    pop("/p/p1/library")
    expect(s().ui.exportDialogOpen).toBe(false)
    expect(s().ui.settingsOpen).toBe(false)
    expect(s().ui.view).toBe("develop")
    expect(url()).toBe("/p/p1/develop/a")
  })

  it("Back closes an open module overlay (drawer or sheet) through the back event, and keeps the screen", () => {
    let open = true
    const off = on("back", () => {
      if (!open) return false
      open = false
      return true
    })
    s().catalog.focusImage("a")
    s().ui.setView("develop")
    pop("/p/p1/library")
    expect(open).toBe(false)
    expect(s().ui.view).toBe("develop")
    expect(url()).toBe("/p/p1/develop/a")
    off()
  })

  it("a target that cannot be honoured falls back and rewrites the entry", () => {
    s().catalog.setView("grid")
    pop("/p/p1/library?view=compare") // nothing selected
    expect(s().ui.view).toBe("library")
    expect(url()).toBe("/p/p1/library")
    pop("/p/p1/develop/gone") // deleted photo
    expect(s().ui.view).toBe("library")
    expect(url()).toBe("/p/p1/library")
    pop("/bogus")
    expect(s().ui.view).toBe("library")
  })

  it("closing the project lands on Welcome; Back to a project that is not open stays on Welcome", () => {
    s().catalog.closeProject()
    s().ui.setView("welcome")
    expect(url()).toBe("/welcome")
    pop("/p/p1/library")
    expect(s().ui.view).toBe("welcome")
    expect(url()).toBe("/welcome")
  })

  it("while paused (boot restore) nothing is mirrored; resuming rewrites the entry to what the store shows", () => {
    pauseRouteSync()
    s().catalog.focusImage("b")
    s().ui.setView("develop")
    expect(url()).toBe("/p/p1/library")
    resumeRouteSync()
    expect(url()).toBe("/p/p1/develop/b")
    expect(locationOf(s())).toEqual({ kind: "develop", projectId: "p1", imageId: "b" })
  })
})

describe("boot URL handling", () => {
  it("an old hash URL and the bare root land on /welcome", () => {
    const store = resetStore([])
    s0(store)
    for (const start of ["/#/develop", "/"]) {
      window.history.replaceState(null, "", start)
      const stop = startRouteSync(store)
      expect(window.location.pathname + window.location.hash).toBe("/welcome")
      stop()
    }
  })
})

/**
 * Puts a store back on Welcome with no project.
 * @param store - The store.
 */
function s0(store: ReturnType<typeof resetStore>) {
  store.getState().catalog.closeProject()
  store.getState().ui.setView("welcome")
}

describe("restoreProject (guards)", () => {
  it("OPFS project opens; unknown project is not found; lapsed folder permission is reported, never requested", async () => {
    const { loadDirectoryHandle } = await import("@/core/storage/helpers/filesystem-api.helpers")
    const { openProject } = await import("@/shared/services/catalog")
    const { restoreProject } = await import("@/app/router/helpers/guards.helpers")

    mocked(loadDirectoryHandle).mockResolvedValue(null)
    mocked(openProject).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    expect(await restoreProject("opfs")).toBe("ok")
    expect(await restoreProject("gone")).toBe("not-found")

    const requestPermission = vi.fn()
    mocked(loadDirectoryHandle).mockResolvedValue({
      queryPermission: vi.fn().mockResolvedValue("prompt"),
      requestPermission
    } as unknown as FileSystemDirectoryHandle)
    mocked(openProject).mockClear()
    expect(await restoreProject("folder")).toBe("needs-permission")
    expect(requestPermission).not.toHaveBeenCalled()
    expect(openProject).not.toHaveBeenCalled()
  })
})
