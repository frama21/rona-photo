import { lazy, Suspense } from "react"
import { TooltipProvider } from "@/shared/components/ui/tooltip"
import { Toaster } from "@/shared/components/ui/toast"
import { ConfirmDialogGate } from "@/shared/components/ui/confirm-dialog-gate"
import { SkipLink } from "@/shared/components/ui/skip-link"
import { AnnouncerRegions } from "@/shared/components/a11y"
import { ActionHud } from "@/shared/components/action-hud"
import { ExportQueueSheet } from "@/shared/components/export-queue"
import { RouteLoader } from "@/shared/components/ui/route-loader"
import { useAppStore } from "@/app/stores"
import { ThemeProvider } from "./providers/ThemeProvider"
import { GlobalErrorBoundary } from "./providers/ErrorBoundary"
import { RouteErrorBoundary } from "./providers/RouteErrorBoundary"
import { routeForView } from "./router/helpers/route.helper"
import { loadAppShell } from "./router/services/route-preload.service"
import { useShownScreen } from "./router/hooks/use-shown-screen.hook"
import { usePreload } from "./router/hooks/use-preload.hook"
import { ScreenChange } from "./router/layouts/screen/ScreenChange"
import { useGlobalShortcuts } from "./router/layouts/hooks/use-global-shortcuts.hook"
import { useT } from "@/shared/i18n"
import { AppRouter } from "./router"
import { ModalHost } from "./modals/modal-host"

// Route-level code splitting (TDD §12.5 bundle budgets): the heavy Library and
// Develop trees (grid, engine, panels) load on demand; Welcome stays eager.
// The project chrome (navbar, banners, status bar) ships with those screens, not with Welcome.
const AppShell = lazy(loadAppShell)
// Ambiguities only exist once a project is open, so the dialog (and the catalog code behind it) loads with it.
const CatalogAmbiguityDialog = lazy(() =>
  import("@/shared/components/catalog-ambiguity").then(m => ({ default: m.CatalogAmbiguityDialog }))
)

function CurrentPage() {
  const t = useT()

  const view = useAppStore(s => s.ui.view)
  const projectId = useAppStore(s => s.catalog.projectId)
  useGlobalShortcuts()
  usePreload()

  // Welcome until a project is open; the screen shown may lag `view` while a View Transition prepares (see the hook).
  const shown = useShownScreen(!projectId || view === "welcome" ? "welcome" : view)
  if (shown === "welcome") {
    const Welcome = routeForView("welcome").page
    return (
      <>
        <RouteErrorBoundary>
          <Welcome />
        </RouteErrorBoundary>
        <ScreenChange />
      </>
    )
  }
  const Page = routeForView(shown).page
  return (
    <Suspense fallback={<RouteLoader label={t("app.app.opening-workspace")} />}>
      {/* Keyed by view: switching screens remounts the chrome with the page, as before the shell was shared. */}
      <AppShell key={shown} view={shown === "develop" ? "develop" : "library"}>
        {/* A crash in the screen shows an error state here; the shell (navbar) stays usable. */}
        <RouteErrorBoundary>
          <Page />
        </RouteErrorBoundary>
      </AppShell>
    </Suspense>
  )
}

/**
 * Lights out (UID §11.1, key L): everything but the photo fades back so the
 * image is the only thing competing for your eye. Chrome stays interactive —
 * hovering the dimmed area brings it back, like Lightroom's dimmed mode.
 */
function LightsOutLayer() {
  const t = useT()

  const lightsOut = useAppStore(s => s.ui.lightsOut)
  const toggleLightsOut = useAppStore(s => s.ui.toggleLightsOut)
  if (!lightsOut) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-(--z-toast) flex items-start justify-center">
      <button
        type="button"
        aria-label={t("app.app.turn-the-lights-back")}
        onClick={toggleLightsOut}
        className="pointer-events-auto mt-3 rounded-full border border-panel-border bg-toolbar px-3 py-1 text-xs text-muted-foreground shadow-lg transition-opacity hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("app.app.lights-out-press-l")}
      </button>
    </div>
  )
}

export function App() {
  const lightsOut = useAppStore(s => s.ui.lightsOut)
  const projectOpen = useAppStore(s => s.catalog.projectId !== null)
  return (
    <GlobalErrorBoundary>
      <ThemeProvider>
        <TooltipProvider>
          <div
            data-lights-out={lightsOut ? "true" : undefined}
            className="flex h-full flex-col overflow-hidden bg-background text-foreground"
          >
            <SkipLink />
            <AppRouter>
              <CurrentPage />
            </AppRouter>
          </div>
          <ModalHost />
          <LightsOutLayer />
          <AnnouncerRegions />
          <ExportQueueSheet />
          <ActionHud />
          <Toaster />
          <ConfirmDialogGate />
          {projectOpen && (
            <Suspense fallback={null}>
              <CatalogAmbiguityDialog />
            </Suspense>
          )}
        </TooltipProvider>
      </ThemeProvider>
    </GlobalErrorBoundary>
  )
}
