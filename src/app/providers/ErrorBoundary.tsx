/** Global error boundary (TDD §14.2). */
import { Component, type ErrorInfo, type ReactNode } from "react"
import { toast } from "@/shared/components/ui/services/toast.service"
import { Button } from "@/shared/components/ui/button"
import { t } from "@/shared/i18n"

interface State {
  hasError: boolean
  error: Error | null
}

export class GlobalErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, error: null }

  /**
   * Switches the boundary to its error screen after a render error.
   * @param error - The error thrown while rendering.
   * @returns The next boundary state.
   */
  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  /**
   * Logs the error and shows it as a toast.
   * @param error - The error thrown while rendering.
   * @param info - React's component stack for the error.
   */
  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Global error:", error, info)
    toast({ type: "error", title: t("app.error-boundary.something-went-wrong"), description: error.message })
  }

  /**
   * Renders the children, or the recovery screen after an error.
   * @returns The children, or the error screen with a Try again button.
   */
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-4 bg-background p-8 text-center">
          <h1 className="text-xl font-semibold text-foreground">{t("app.error-boundary.something-went-wrong")}</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            {this.state.error?.message ?? t("app.error-boundary.unexpected")} {t("app.error-boundary.edits-saved")}
          </p>
          <div className="flex gap-2">
            <Button onClick={() => this.setState({ hasError: false, error: null })}>
              {t("app.error-boundary.try-again")}
            </Button>
            <Button variant="outline" onClick={() => window.location.reload()}>
              {t("app.error-boundary.reload-app")}
            </Button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
