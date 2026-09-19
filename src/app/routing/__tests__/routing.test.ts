/** Typed route table and history integration (SRS-ARC-011): Back closes an overlay first, then moves between screens. */
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { resetStore } from "../../../shared/store/__tests__/store-test-utils"
import { pathOf, routeFromHash, routeOf, ROUTES, type Route } from "../route-table"
import { startHistorySync } from "../history-sync"

describe("route table", () => {
  const base = { projectId: "p", uiView: "library", catalogView: "grid" } as const

  it("maps store state to a route", () => {
    expect(routeOf({ ...base, projectId: null })).toBe("welcome")
    expect(routeOf({ ...base, uiView: "welcome" })).toBe("welcome")
    expect(routeOf(base)).toBe("library")
    expect(routeOf({ ...base, catalogView: "loupe" })).toBe("library")
    expect(routeOf({ ...base, catalogView: "compare" })).toBe("compare")
    expect(routeOf({ ...base, uiView: "develop", catalogView: "compare" })).toBe("develop")
  })

  it("paths round-trip and unknown hashes are rejected", () => {
    for (const r of Object.keys(ROUTES) as Route[]) expect(routeFromHash(pathOf(r))).toBe(r)
    expect(routeFromHash("")).toBe("welcome")
    expect(routeFromHash("#/nope")).toBeNull()
  })
})

describe("history sync", () => {
  let store: ReturnType<typeof resetStore>
  let stop: () => void
  const s = () => store.getState()
  /** What the browser does on Back/Forward: the entry changes, then `popstate` fires. */
  const pop = (hash: string) => {
    window.history.replaceState(null, "", hash)
    window.dispatchEvent(new PopStateEvent("popstate"))
  }

  beforeEach(() => {
    store = resetStore(["a", "b", "c"])
    s().ui.setView("library")
    stop = startHistorySync(store)
  })
  afterEach(() => stop())

  it("mirrors screen changes into the URL", () => {
    expect(window.location.hash).toBe("#/library")
    s().editor.openInEditor("a")
    s().ui.setView("develop")
    expect(window.location.hash).toBe("#/develop")
    s().ui.setView("library")
    expect(window.location.hash).toBe("#/library")
  })

  it("Back and Forward move between screens", () => {
    s().editor.openInEditor("a")
    s().ui.setView("develop")
    pop("#/library")
    expect(s().ui.view).toBe("library")
    pop("#/develop")
    expect(s().ui.view).toBe("develop")
  })

  it("Back closes an open overlay first and keeps the screen", () => {
    s().ui.setView("develop")
    s().ui.setExportDialogOpen(true)
    s().ui.setSettingsOpen(true)
    pop("#/library")
    expect(s().ui.exportDialogOpen).toBe(false)
    expect(s().ui.settingsOpen).toBe(false)
    expect(s().ui.view).toBe("develop")
    expect(window.location.hash).toBe("#/develop")
  })

  it("a target that cannot be honoured falls back and rewrites the entry", () => {
    s().catalog.setView("grid")
    pop("#/compare") // nothing selected
    expect(s().ui.view).toBe("library")
    expect(window.location.hash).toBe("#/library")
    pop("#/bogus")
    expect(s().ui.view).toBe("library")
  })

  it("closing the project lands on Welcome; Back to a screen without a project stays on Welcome", () => {
    s().catalog.closeProject()
    s().ui.setView("welcome")
    expect(window.location.hash).toBe("#/")
    pop("#/library")
    expect(s().ui.view).toBe("welcome")
    expect(window.location.hash).toBe("#/")
  })
})
