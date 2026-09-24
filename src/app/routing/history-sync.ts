/**
 * Browser history integration for the route table (SRS-ARC-011). The store stays the source of truth: every route
 * change is mirrored into `history` (push), and Back/Forward are translated back into store changes. Back closes an
 * open overlay first, and only then moves between screens.
 */
import type { StoreApi } from "zustand"
import type { AppStore } from "@shared/store"
import { pathOf, routeFromHash, routeOf, type Route } from "./route-table"

type Store = Pick<StoreApi<AppStore>, "getState" | "subscribe">

/**
 * The route the store currently shows.
 * @param s - The store state.
 * @returns The current route.
 */
function currentRoute(s: AppStore): Route {
  return routeOf({ projectId: s.catalog.projectId, uiView: s.ui.view, catalogView: s.catalog.view })
}

/**
 * Closes every overlay; returns whether one was open.
 * @param s - The store state.
 * @returns True if an overlay was open (and is now closed).
 */
export function closeOverlays(s: AppStore): boolean {
  const { ui } = s
  const open =
    ui.importDialogOpen ||
    ui.exportDialogOpen ||
    ui.settingsOpen ||
    ui.shortcutsHelpOpen ||
    ui.enhanceDialogOpen ||
    ui.mobileSidebarOpen ||
    ui.mobileBottomSheet !== "none"
  if (!open) return false
  ui.setImportDialogOpen(false)
  ui.setExportDialogOpen(false)
  ui.setSettingsOpen(false)
  ui.setShortcutsHelpOpen(false)
  ui.closeEnhanceDialog()
  ui.setMobileSidebarOpen(false)
  ui.setMobileBottomSheet("none")
  return true
}

/**
 * Moves the store to `route`, falling back to the Library when the target's prerequisites are gone.
 * @param s - The store state.
 * @param route - The route to show.
 * @returns Nothing; the store is updated in place.
 */
export function applyRoute(s: AppStore, route: Route): void {
  const { ui, catalog, editor } = s
  if (route === "welcome") return ui.setView("welcome")
  if (!catalog.projectId) return ui.setView("welcome")
  if (route === "develop") {
    const id = catalog.activeImageId
    if (id) {
      editor.openInEditor(id)
      return ui.setView("develop")
    }
    route = "library"
  }
  const n = catalog.selectedImageIds.length
  if (route === "compare" && n >= 2 && n <= 4) catalog.setView("compare")
  else if (catalog.view === "compare") catalog.setView("grid")
  ui.setView("library")
}

/**
 * Wires the store to `history`; returns the teardown.
 * @param store - The app store.
 * @param win - The window whose history is used (injectable for tests).
 * @returns A function that removes the listeners.
 */
export function startHistorySync(store: Store, win: Window = window): () => void {
  let shown = currentRoute(store.getState())
  win.history.replaceState({ route: shown }, "", pathOf(shown))
  let restoring = false

  const unsubscribe = store.subscribe(state => {
    if (restoring) return
    const next = currentRoute(state)
    if (next === shown) return
    shown = next
    win.history.pushState({ route: next }, "", pathOf(next))
  })

  /** Back/forward: closes an open overlay first, otherwise moves the store to the route in the URL. */
  const onPopState = () => {
    const s = store.getState()
    // Back with an overlay open only dismisses it: undo the history step so the URL still matches the screen.
    if (closeOverlays(s)) {
      win.history.pushState({ route: shown }, "", pathOf(shown))
      return
    }
    const target = routeFromHash(win.location.hash) ?? "library"
    restoring = true
    try {
      applyRoute(store.getState(), target)
    } finally {
      restoring = false
    }
    const landed = currentRoute(store.getState())
    shown = landed
    // A target that could not be honoured (e.g. Develop with no active photo) rewrites the entry instead of lying.
    if (landed !== target) win.history.replaceState({ route: landed }, "", pathOf(landed))
  }
  win.addEventListener("popstate", onPopState)
  return () => {
    unsubscribe()
    win.removeEventListener("popstate", onPopState)
  }
}
