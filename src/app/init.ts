/** Application bootstrap (TDD §3.1 app/init). */
import { initStorage } from "@shared/api/storage"
import { getProjectDirHandle } from "@features/catalog"
import { useAppStore } from "@shared/store"
import { setLocale } from "@shared/i18n"
import { createUpdateController } from "./update-controller"
import { startHistorySync } from "./routing"
import { flushProjectSave, registerDirHandleResolver, startPersistence } from "./persistence"
import { watchTrustedTypesViolations } from "@shared/lib/trusted-types-report"

/** Resolves once the interface language is loaded, so the first render already shows real copy, not keys. */
export function initApp(): Promise<void> {
  void initStorage()
  // The persisted (or detected) language, loaded together with the English fallback.
  const ready = setLocale(useAppStore.getState().ui.locale)
  // Development only: `?locale=pseudo` shows accented, +40 % copy to expose clipping (SRS-I18-006).
  if (import.meta.env.DEV && new URLSearchParams(location.search).get("locale") === "pseudo")
    void setLocale("pseudo")

  // Trusted Types report-only trial (SRS-NFR-012): violations feed "Copy diagnostics", not a server.
  watchTrustedTypesViolations()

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
    import("virtual:pwa-register")
      .then(({ registerSW }) => {
        // A waiting worker is applied only when no project is open or on request (SRS-PWA-002).
        const controller = createUpdateController(useAppStore, () => void updateSW(true))
        const updateSW = registerSW({ immediate: true, onNeedRefresh: controller.onNeedRefresh })
      })
      .catch(() => undefined)
  }
  return ready
}
