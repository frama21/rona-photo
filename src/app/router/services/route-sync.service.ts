/**
 * Store ⇄ URL sync (SRS-ARC-011, ADR-0020; ported from the hash-based history-sync of ADR-0004). The store stays the
 * source of truth for which screen shows: screen changes are mirrored into path URLs, and Back/Forward are translated
 * back into store changes. Back closes an open overlay first, and only then moves between screens. Switching photos
 * inside Develop replaces the entry (it never did add history). A deep link is restored only at boot (guards.ts);
 * Back into a project that is no longer open stays on Welcome, as before.
 */

import type { AppStore } from "@/app/stores"
import { parseLocation, pathOf, paths, type AppLocation } from "../paths"
import { request } from "@/shared/events"
import type { Store } from "@/app/router/types/route-sync.types"

/**
 * The location the store currently shows.
 * @param s - The store state.
 * @returns The current location.
 */
export function locationOf(s: AppStore): AppLocation {
  const projectId = s.catalog.projectId
  if (!projectId || s.ui.view === "welcome") return { kind: "welcome" }
  const imageId = s.catalog.activeImageId
  if (s.ui.view === "develop" && imageId) return { kind: "develop", projectId, imageId }
  return { kind: "library", projectId, compare: s.catalog.view === "compare" }
}

/**
 * Closes every overlay; returns whether one was open.
 * @param s - The store state.
 * @returns True if an overlay was open (and is now closed).
 */
function closeOverlays(s: AppStore): boolean {
  const { ui } = s
  const open =
    ui.importDialogOpen ||
    ui.exportDialogOpen ||
    ui.settingsOpen ||
    ui.shortcutsHelpOpen ||
    ui.suiteWorkflowOpen ||
    ui.enhanceDialogOpen
  // Module overlays (the mobile catalog drawer, Develop's bottom sheet) close themselves on the `back` request.
  if (!open) return request("back", undefined)
  ui.setImportDialogOpen(false)
  ui.setExportDialogOpen(false)
  ui.setSettingsOpen(false)
  ui.setShortcutsHelpOpen(false)
  ui.closeModal("suite-workflow")
  ui.closeEnhanceDialog()
  return true
}

/**
 * Moves the store to `loc`, falling back to the Library (or Welcome) when the target's prerequisites are gone.
 * @param s - The store state.
 * @param loc - The location to show.
 * @returns Nothing; the store is updated in place.
 */
export function applyLocation(s: AppStore, loc: AppLocation): void {
  const { ui, catalog } = s
  if (loc.kind === "welcome") return ui.setView("welcome")
  // Only the open project can be shown; any other one means Welcome (restoring happens at boot, in guards.ts).
  if (!catalog.projectId || catalog.projectId !== loc.projectId) return ui.setView("welcome")
  if (loc.kind === "develop") {
    if (catalog.images.some(i => i.id === loc.imageId)) {
      catalog.focusImage(loc.imageId)
      return ui.setView("develop")
    }
  }
  const n = catalog.selectedImageIds.length
  const compare = loc.kind === "library" && loc.compare
  if (compare && n >= 2 && n <= 4) catalog.setView("compare")
  else if (catalog.view === "compare") catalog.setView("grid")
  ui.setView("library")
}

let paused = false
let reconcile: (() => void) | null = null

/** Stops mirroring store changes into the URL (while a deep link is being restored at boot). */
export function pauseRouteSync(): void {
  paused = true
}

/** Resumes mirroring and rewrites the current entry to whatever the store now shows. */
export function resumeRouteSync(): void {
  paused = false
  reconcile?.()
}

/**
 * Wires the store to `history`; returns the teardown.
 * @param store - The app store.
 * @param win - The window whose history is used (injectable for tests).
 * @returns A function that removes the listeners.
 */
export function startRouteSync(store: Store, win: Window = window): () => void {
  /**
   * The address bar's path and search.
   * @returns The current URL path.
   */
  const current = () => win.location.pathname + win.location.search
  // Old hash URLs (`#/develop`, v2.2 and earlier) and the bare root land on Welcome — a refresh on them always did.
  if (win.location.hash.startsWith("#/") || win.location.pathname === "/") {
    win.history.replaceState(null, "", paths.welcome())
  }
  // A project URL at boot waits for guards.ts to restore it before anything is mirrored.
  const boot = parseLocation(win.location.pathname, win.location.search)
  paused = boot !== null && boot.kind !== "welcome"
  let shown = current()
  let restoring = false

  /** Rewrites the current entry to what the store shows (after a boot restore). */
  reconcile = () => {
    shown = pathOf(locationOf(store.getState()))
    if (shown !== current()) win.history.replaceState(null, "", shown)
  }

  const unsubscribe = store.subscribe(state => {
    if (restoring || paused) return
    const loc = locationOf(state)
    const next = pathOf(loc)
    if (next === shown) return
    const prev = parseLocation(win.location.pathname, win.location.search)
    // Photo-to-photo inside Develop never added history; keep it that way.
    const replace = loc.kind === "develop" && prev?.kind === "develop" && prev.projectId === loc.projectId
    shown = next
    if (replace) win.history.replaceState(null, "", next)
    else win.history.pushState(null, "", next)
  })

  /** Back/forward: closes an open overlay first, otherwise moves the store to the location in the URL. */
  const onPopState = () => {
    if (paused) return
    const s = store.getState()
    // Back with an overlay open only dismisses it: redo the history step so the URL still matches the screen.
    if (closeOverlays(s)) {
      win.history.pushState(null, "", shown)
      return
    }
    // An unknown entry falls back to the open project's Library (Welcome when none), as the hash router did.
    const target = parseLocation(win.location.pathname, win.location.search) ?? {
      kind: "library",
      projectId: s.catalog.projectId ?? "",
      compare: false
    }
    restoring = true
    try {
      applyLocation(store.getState(), target)
    } finally {
      restoring = false
    }
    const landed = pathOf(locationOf(store.getState()))
    shown = landed
    // A target that could not be honoured (a closed project, a deleted photo) rewrites the entry instead of lying.
    if (landed !== current()) win.history.replaceState(null, "", landed)
  }
  win.addEventListener("popstate", onPopState)
  return () => {
    unsubscribe()
    win.removeEventListener("popstate", onPopState)
    reconcile = null
  }
}
