/** Application bootstrap (TDD §3.1 app/init). */
import { initStorage } from "@shared/api/storage"
import { getProjectDirHandle } from "@features/catalog"
import { useAppStore } from "@shared/store"
import { setLocale } from "@shared/i18n"
import { startHistorySync } from "./routing"
import { flushProjectSave, registerDirHandleResolver, startPersistence } from "./persistence"

/** Resolves once the interface language is loaded, so the first render already shows real copy, not keys. */
export function initApp(): Promise<void> {
  void initStorage()
  // The persisted (or detected) language, loaded together with the English fallback.
  const ready = setLocale(useAppStore.getState().ui.locale)
  // Development only: `?locale=pseudo` shows accented, +40 % copy to expose clipping (SRS-I18-006).
  if (import.meta.env.DEV && new URLSearchParams(location.search).get("locale") === "pseudo")
    void setLocale("pseudo")

  // The store knows nothing about saving: persistence subscribes to it (SRS-ARC-007).
  registerDirHandleResolver(getProjectDirHandle)
  startPersistence(useAppStore)
  startHistorySync(useAppStore)

  // Flush pending project writes when the tab closes (TDD §4.3)
  window.addEventListener("beforeunload", () => {
    flushProjectSave()
  })

  // PWA service worker (vite-plugin-pwa virtual module; absent in dev)
  if (import.meta.env.PROD) {
    import("virtual:pwa-register").then(({ registerSW }) => registerSW({ immediate: true })).catch(() => undefined)
  }
  return ready
}
