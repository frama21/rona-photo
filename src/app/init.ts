/** Application bootstrap (TDD §3.1 app/init). */
import { initStorage } from "@/core/storage/storage"
import { getProjectDirHandle } from "@/app/stores/catalog/services"
import { useAppStore } from "@/app/stores"
import { registerCatalogues, setLocale } from "@/shared/i18n"
import { catalogues } from "./i18n"
import { startPwa } from "./pwa"
import { startRouteSync } from "./router/route-sync"
import { flushProjectSave, registerDirHandleResolver, startPersistence } from "./stores/persistence"
import { watchTrustedTypesViolations } from "@/shared/lib/trusted-types-report"
import { errorMessage } from "@/core/lib/error-message"
import { setOperationReporter } from "@/core/ai/operation-reporter"

/**
 * Resolves once the interface language is loaded, so the first render already shows real copy, not keys.
 * @returns A promise that resolves when the interface language is ready.
 */
export function initApp(): Promise<void> {
  void initStorage()
  registerCatalogues(catalogues)
  // The persisted (or detected) language, loaded together with the English fallback.
  const ready = setLocale(useAppStore.getState().ui.locale)
  // Development only: `?locale=pseudo` shows accented, +40 % copy to expose clipping (SRS-I18-006).
  if (import.meta.env.DEV && new URLSearchParams(location.search).get("locale") === "pseudo")
    void setLocale("pseudo")

  // Trusted Types report-only trial (SRS-NFR-012): violations feed "Copy diagnostics", not a server.
  watchTrustedTypesViolations()

  // AI model loads show in the status bar; core/ai only reports (ADR-0020).
  setOperationReporter({
    startOperation: (id, label) => useAppStore.getState().status.startOperation(id, label),
    completeOperation: id => useAppStore.getState().status.completeOperation(id),
    failOperation: (id, err) => useAppStore.getState().status.failOperation(id, errorMessage(err))
  })

  // The store knows nothing about saving: persistence subscribes to it (SRS-ARC-007).
  registerDirHandleResolver(getProjectDirHandle)
  startPersistence(useAppStore)
  startRouteSync(useAppStore)

  // Flush pending project writes when the tab closes (TDD §4.3)
  window.addEventListener("beforeunload", () => {
    flushProjectSave()
  })

  // Service worker, update and offline notices (SRS-PWA-001/002) — translated, so after the language loads.
  void ready.then(() => startPwa(useAppStore))
  return ready
}
