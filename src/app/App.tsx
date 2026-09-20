import { lazy, Suspense } from "react"
import { MotionConfig } from "framer-motion"
import { TooltipProvider } from "@shared/ui/tooltip"
import { Toaster } from "@shared/ui/toast"
import { SkipLink } from "@shared/ui/skip-link"
import { AnnouncerRegions } from "@shared/a11y"
import { RouteLoader } from "@shared/ui/route-loader"
import { useAppStore } from "@shared/store"
import { ThemeProvider } from "./providers/ThemeProvider"
import { GlobalErrorBoundary } from "./providers/ErrorBoundary"
import { WelcomePage } from "@features/welcome"
import { useGlobalShortcuts } from "@features/shortcuts"
import { useT } from "@shared/i18n"

// Route-level code splitting (TDD §12.5 bundle budgets): the heavy Library and
// Develop trees (grid, engine, panels) load on demand; Welcome stays eager.
const LibraryPage = lazy(() => import("@features/library").then(m => ({ default: m.LibraryPage })))
const DevelopPage = lazy(() => import("@features/develop").then(m => ({ default: m.DevelopPage })))

function CurrentPage() {
  const t = useT()

  const view = useAppStore(s => s.ui.view)
  const projectId = useAppStore(s => s.catalog.projectId)
  useGlobalShortcuts()

  if (!projectId || view === "welcome") return <WelcomePage />
  return (
    <Suspense fallback={<RouteLoader label={t("app.app.opening-workspace")} />}>
      {view === "develop" ? <DevelopPage /> : <LibraryPage />}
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
        {/* reducedMotion="user" makes framer-motion (toast, and any future JS
            animation) honour prefers-reduced-motion — the CSS @media block only
            covers CSS animations, so the toast used to slide regardless. */}
        <MotionConfig reducedMotion="user">
          <TooltipProvider>
            <div
              data-lights-out={lightsOut ? "true" : undefined}
              className="flex h-full flex-col overflow-hidden bg-background text-foreground"
            >
              <SkipLink />
              <CurrentPage />
            </div>
            <LightsOutLayer />
            <AnnouncerRegions />
            <Toaster />
          </TooltipProvider>
        </MotionConfig>
      </ThemeProvider>
    </GlobalErrorBoundary>
  )
}
