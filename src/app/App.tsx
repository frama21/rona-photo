import { lazy, Suspense } from "react"
import { TooltipProvider } from "@/shared/components/ui/tooltip"
import { Toaster } from "@/shared/components/ui/toast"
import { ConfirmDialogHost } from "@/shared/components/ui/confirm-dialog"
import { SkipLink } from "@/shared/components/ui/skip-link"
import { AnnouncerRegions } from "@/shared/components/a11y"
import { ExportQueueSheet } from "@/shared/components/export-queue"
import { RouteLoader } from "@/shared/components/ui/route-loader"
import { useAppStore } from "@/app/stores"
import { ThemeProvider } from "./providers/ThemeProvider"
import { GlobalErrorBoundary } from "./providers/ErrorBoundary"
import { routeForView } from "./router/helpers/route.helper"
import { ScreenChange } from "./router/layouts/screen/ScreenChange"
import { useGlobalShortcuts } from "./router/layouts/hooks/use-global-shortcuts.hook"
import { useT } from "@/shared/i18n"
import { AppRouter } from "./router"
import { ModalHost } from "./modals/modal-host"

// Route-level code splitting (TDD §12.5 bundle budgets): the heavy Library and
// Develop trees (grid, engine, panels) load on demand; Welcome stays eager.
// The project chrome (navbar, banners, status bar) ships with those screens, not with Welcome.
const AppShell = lazy(() => import("./router/layouts/app-shell").then(m => ({ default: m.AppShell })))

function CurrentPage() {
  const t = useT()

  const view = useAppStore(s => s.ui.view)
  const projectId = useAppStore(s => s.catalog.projectId)
  useGlobalShortcuts()

  if (!projectId || view === "welcome") {
    const Welcome = routeForView("welcome").page
    return (
      <>
        <Welcome />
        <ScreenChange />
      </>
    )
  }
  const Page = routeForView(view).page
  return (
    <Suspense fallback={<RouteLoader label={t("app.app.opening-workspace")} />}>
      {/* Keyed by view: switching screens remounts the chrome with the page, as before the shell was shared. */}
      <AppShell key={view} view={view === "develop" ? "develop" : "library"}>
        <Page />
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
    <div className="pointer-events-none fixed inset-0 z-750 flex items-start justify-center">
      <button
        type="button"
        aria-label={t("app.app.turn-the-lights-back")}
        onClick={toggleLightsOut}
        className="pointer-events-auto mt-3 rounded-full border border-panel-border bg-toolbar/90 px-3 py-1 text-xs text-muted-foreground shadow-lg backdrop-blur transition-opacity hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("app.app.lights-out-press-l")}
      </button>
    </div>
  )
}

export function App() {
  const lightsOut = useAppStore(s => s.ui.lightsOut)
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
          <Toaster />
          <ConfirmDialogHost />
        </TooltipProvider>
      </ThemeProvider>
    </GlobalErrorBoundary>
  )
}
