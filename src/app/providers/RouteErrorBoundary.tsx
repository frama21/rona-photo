/** Route-level error boundary: one screen crashing keeps the app shell (navbar, modals) alive. */

import { Component, type ErrorInfo, type ReactNode } from "react"
import { useLocation } from "wouter"
import { TriangleAlert } from "lucide-react"
import { recordError } from "@/shared/services/error-log.service"
import { Button } from "@/shared/components/ui/Button"
import { t } from "@/shared/i18n"
import type { RouteBoundaryProps, RouteBoundaryState } from "./types/route-error-boundary.types"
import { CHUNK_LOAD_ERROR } from "./constants/error-boundary.constants"

class RouteBoundary extends Component<RouteBoundaryProps, RouteBoundaryState> {
  state: RouteBoundaryState = { error: null }

  /**
   * Switches the boundary to its error state after a render error or a failed lazy chunk.
   * @param error - The error thrown while rendering.
   * @returns The next boundary state.
   */
  static getDerivedStateFromError(error: Error): RouteBoundaryState {
    return { error }
  }

  /**
   * Logs the error for "Copy diagnostics" (the error state already tells the user, so no toast on top).
   * @param error - The error thrown while rendering.
   * @param info - React's component stack for the error.
   */
  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Route error:", error, info)
    recordError(`${t("app.route-error.title")}: ${error.message}`)
  }

  /**
   * A navigation (new `resetKey`) retries the screen, so leaving a broken screen never leaves the error behind.
   * @param prev - The previous props.
   */
  componentDidUpdate(prev: RouteBoundaryProps): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  /**
   * Renders the screen, or the error state (design system: EmptyState with `role="alert"`).
   * @returns The children, or the error state with Try again / Reload.
   */
  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    // A lazy chunk that failed to load stays rejected inside React.lazy, so only a reload recovers from it.
    const chunkFailed = CHUNK_LOAD_ERROR.test(error.message)
    return (
      <div
        role="alert"
        className="flex h-full min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-background px-4 py-8 text-center text-muted-foreground"
      >
        <TriangleAlert aria-hidden="true" className="size-10" />
        <h2 className="text-base font-semibold text-foreground">{t("app.route-error.title")}</h2>
        <p className="max-w-[36ch]">{t(chunkFailed ? "app.route-error.chunk-body" : "app.route-error.body")}</p>
        {chunkFailed ? (
          <Button variant="flat" color="accent" size="small" onClick={() => window.location.reload()}>
            {t("app.error-boundary.reload-app")}
          </Button>
        ) : (
          <Button variant="flat" color="accent" size="small" onClick={() => this.setState({ error: null })}>
            {t("app.error-boundary.try-again")}
          </Button>
        )}
      </div>
    )
  }
}

/**
 * Wraps one routed screen; the boundary resets on navigation (keyed by the current path).
 * @param props - `children`: the screen.
 */
export function RouteErrorBoundary({ children }: Readonly<{ children: ReactNode }>) {
  const [path] = useLocation()
  return <RouteBoundary resetKey={path}>{children}</RouteBoundary>
}
