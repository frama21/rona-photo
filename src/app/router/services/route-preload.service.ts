import { MODALS } from "@/app/modals/constants/modal-host.constants"
import { canPrefetch, whenIdle } from "@/shared/helpers/prefetch.helpers"
import { ROUTES } from "../constants/routes.constants"

/** Set when `preloadRoutes()` has fetched everything. */
let loaded = false

/**
 * Loads the project chrome chunk (navbar, banners, status bar) shared by Library and Develop.
 * @returns The app shell component.
 */
export const loadAppShell = () => import("../layouts/AppShell").then(m => ({ default: m.AppShell }))

/**
 * Fetches the chunks behind the project screens (Library, Develop and their shell), so opening a project shows them at
 * once instead of a loader. Safe to call repeatedly: the module cache makes the second call free.
 * @returns A promise that settles when the chunks are in (failures are ignored: the real navigation will retry).
 */
export function preloadRoutes(): Promise<unknown> {
  return Promise.allSettled([
    loadAppShell(),
    import("@/shared/services/catalog"),
    ...ROUTES.map(r => r.preload?.())
  ]).then(results => {
    loaded = results.every(r => r.status === "fulfilled")
    return results
  })
}

/**
 * Whether every project screen's code has been fetched (so a screen change cannot suspend).
 * @returns True once `preloadRoutes()` has succeeded.
 */
export function routesLoaded(): boolean {
  return loaded
}

/**
 * Fetches modal chunks ahead of their first open.
 * @param ids - Modal ids (`settings`, `export`, …); unknown ids are ignored.
 */
export function preloadModals(ids: readonly string[]): void {
  for (const m of MODALS) if (ids.includes(m.id)) void m.preload?.()
}

/**
 * Warms the project screens once the browser is idle on Welcome (skipped on Data Saver and low-end devices).
 * @returns A function that cancels it.
 */
export function warmRoutesWhenIdle(): () => void {
  if (!canPrefetch()) return () => {}
  return whenIdle(() => void preloadRoutes(), 3000)
}

/**
 * Preloads on intent: hovering or focusing an element with `data-preload` loads what it leads to — `routes` for the
 * project screens, or a space-separated list of modal ids. Intent is a signal the user wants it, so Data Saver does not
 * block it.
 * @returns A function that removes the listeners.
 */
export function watchPreloadIntent(): () => void {
  /**
   * Preloads for the element the pointer or focus just reached.
   * @param e - The pointerover or focusin event.
   */
  const onIntent = (e: Event) => {
    const el = (e.target as Element | null)?.closest?.("[data-preload]")
    const what = el?.getAttribute("data-preload")
    if (!what) return
    const wanted = what.split(" ")
    if (wanted.includes("routes")) void preloadRoutes()
    preloadModals(wanted)
  }
  document.addEventListener("pointerover", onIntent, { passive: true })
  document.addEventListener("focusin", onIntent)
  return () => {
    document.removeEventListener("pointerover", onIntent)
    document.removeEventListener("focusin", onIntent)
  }
}
