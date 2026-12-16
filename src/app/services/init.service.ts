/** Application bootstrap (TDD §3.1 app/init). */
import { cleanupExportScratch, initStorage } from "@/core/storage/services"
import { getProjectDirHandle } from "@/shared/services/catalog/services/project-registry.service"
import { projectDbChanged, stampProjectDb } from "@/shared/services/catalog/services/db-watch.service"
import { useAppStore, watchInstall } from "@/app/stores"
import { registerCatalogues, setLocale, t } from "@/shared/i18n"
import { i18nSetup } from "../i18n"
import { hasUnsavedWork } from "../stores/helpers/unsaved-work.helpers"
import { configureCore } from "./configure-core.service"
import { startPwa } from "./pwa.service"
import { startMcpBridge } from "./mcp-start.service"
import { watchRuntimeErrors } from "./runtime-errors.service"
import { startRouteSync } from "../router/services/route-sync.service"
import {
  flushProjectSave,
  registerCatalogSync,
  registerDbWatch,
  registerDirHandleResolver,
  startPersistence
} from "../stores/persistence"
import { watchTrustedTypesViolations } from "@/shared/helpers"
import { errorMessage } from "@/core/helpers"
import { setOperationReporter } from "@/core/ai/services"
import { toast } from "@/shared/components/ui"
import { clearExportRunning, readUnfinishedExport } from "@/shared/services"
import { pendingExportJobId, watchExportResume } from "@/features/export"

/**
 * Resolves once the interface language is loaded, so the first render already shows real copy, not keys.
 * @returns A promise that resolves when the interface language is ready.
 */
export function initApp(): Promise<void> {
  configureCore()
  void initStorage()
  // Before anything async: Chrome may offer installing RONA right after load (Settings > About > Install RONA).
  watchInstall()
  registerCatalogues(i18nSetup)
  // The persisted (or detected) language, loaded together with the English fallback.
  const ready = setLocale(useAppStore.getState().ui.locale)
  // Development only: `?locale=pseudo` shows accented, +40 % copy to expose clipping (SRS-I18-006).
  if (import.meta.env.DEV && new URLSearchParams(location.search).get("locale") === "pseudo")
    void setLocale("pseudo")

  // Uncaught errors and rejected promises surface as a (rate-limited) toast and in "Copy diagnostics".
  watchRuntimeErrors()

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
  registerDbWatch({
    stamp: stampProjectDb,
    changed: projectDbChanged,
    keepCopy: (db, handle) => import("@/shared/services/catalog").then(m => m.keepLosingVersion(db, handle)),
    backupFailed: () => void import("@/shared/services/catalog").then(m => m.warnBackupFailed())
  })
  // The catalog code (import pipeline, mirror) loads with the first project, not with Welcome.
  registerCatalogSync((...args) => import("@/shared/services/catalog").then(m => m.syncCatalog(...args)))
  startPersistence(useAppStore)
  // MCP bridge for AI agents: opt-in; nothing loads or connects until the user turns it on (ADR-0047).
  startMcpBridge()
  startRouteSync(useAppStore)

  // A shared catalog that is newer is shown but never written: one info toast per project. A damaged one gets the
  // banner instead (ProjectBanners), not a toast (Katalog.mdx).
  let toasted: string | null = null
  useAppStore.subscribe((state, prev) => {
    const { catalogStatus, projectId } = state.catalog
    if (catalogStatus === "readonly" && catalogStatus !== prev.catalog.catalogStatus && projectId !== toasted) {
      toasted = projectId
      toast({ type: "info", title: t("catalog.read-only-toast") })
    }
  })

  // Back in the window: another app may have changed the shared catalog meanwhile.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return
    if (!useAppStore.getState().catalog.projectId) return
    void import("@/shared/services/catalog").then(async m => {
      const app = await m.refreshCatalog()
      if (app) toast({ type: "info", title: t("catalog.updated-by-toast", { app: appName(app) }) })
      // The project's own database may have been written by another app or tool too (Mcp.mdx).
      await m.checkExternalChange()
    })
  })

  // Flush pending project writes when the tab closes (TDD §4.3); ask first when work would still be lost.
  window.addEventListener("beforeunload", e => {
    flushProjectSave()
    if (hasUnsavedWork(useAppStore.getState())) {
      e.preventDefault()
      e.returnValue = ""
    }
  })

  // pagehide is the last reliable moment on mobile and in bfcache navigations, where beforeunload may never fire.
  window.addEventListener("pagehide", flushProjectSave)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushProjectSave()
  })

  // Service worker, update and offline notices (SRS-PWA-001/002) — translated, so after the language loads.
  void ready.then(() => startPwa(useAppStore))
  // An interrupted batch that can resume keeps its finished files and is offered once its project is open;
  // otherwise just say a reload interrupted an export.
  const resumable = pendingExportJobId()
  void ready.then(resumable ? watchExportResume : announceUnfinishedExport)
  // Temporary export files left by a crashed or closed tab (source tile caches, unshared outputs).
  void cleanupExportScratch(undefined, resumable)
  return ready
}

/**
 * The name an app goes by in messages.
 * @param app - The catalog writer's id.
 * @returns RONA, KALA or NATA.
 */
const appName = (app: string): string => app.split("-")[0].toUpperCase()

/** After a reload that interrupted an export: say so once, pointing at Copy diagnostics. */
function announceUnfinishedExport(): void {
  const marker = readUnfinishedExport()
  if (!marker) return
  clearExportRunning()
  toast({
    type: "warning",
    title: t("app.export-crash.title"),
    description: t("app.export-crash.note", { phase: marker.lastPhase ?? "start" }),
    duration: 12000
  })
}
