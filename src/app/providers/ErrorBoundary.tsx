/** Global error boundary (TDD §14.2). */
import { Component, type ErrorInfo, type ReactNode } from "react"
import { toast } from "@shared/ui/toast"
import { Button } from "@shared/ui/button"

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
    toast({ type: "error", title: "Something went wrong", description: error.message })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-4 bg-background p-8 text-center">
          <h1 className="text-xl font-semibold text-foreground">Something went wrong</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            {this.state.error?.message ?? "An unexpected error occurred."} Your edits are saved locally and will be
            restored.
          </p>
          <div className="flex gap-2">
            <Button onClick={() => this.setState({ hasError: false, error: null })}>Try again</Button>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Reload app
            </Button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
