/** Global error boundary (TDD §14.2). */
import { Component, type ErrorInfo, type ReactNode } from "react"
import { toast } from "@shared/ui/toast"
import { Button } from "@shared/ui/button"
import { t } from "@shared/i18n"

interface State {
  hasError: boolean
  error: Error | null
}

export class GlobalErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, error: null }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Global error:", error, info)
    toast({ type: "error", title: t("app.error-boundary.something-went-wrong"), description: error.message })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-4 bg-background p-8 text-center">
          <h1 className="text-xl font-semibold text-foreground">{t("app.error-boundary.something-went-wrong")}</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            {this.state.error?.message ?? "An unexpected error occurred."} Your edits are saved locally and will be
            restored.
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
