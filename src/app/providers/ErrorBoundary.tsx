/** Global error boundary (TDD §14.2). */

import { Component, type ErrorInfo } from "react"
import { toast } from "@/shared/components/ui/services/toast.service"
import { recordError } from "@/shared/services/error-log.service"
import { useAppStore } from "@/app/stores"
import { Button } from "@/shared/components/ui/Button"
import { t } from "@/shared/i18n"
import type { Props, State } from "./types/error-boundary.types"
import { CHUNK_LOAD_ERROR } from "./constants/error-boundary.constants"

export class GlobalErrorBoundary extends Component<Props, State> {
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
   * Logs the error for "Copy diagnostics" (the recovery screen already says what happened, so no toast on top).
   * @param error - The error thrown while rendering.
   * @param info - React's component stack for the error.
   */
  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Global error:", error, info)
    const title = t("app.error-boundary.something-went-wrong")
    // A part of the app failing has no screen of its own to say so: toast it. The recovery page already says it.
    if (this.props.fallback !== undefined) toast({ type: "error", title, description: error.message })
    else recordError(`${title}: ${error.message}`)
  }

  /**
   * What happened to the user's edits: only claimed saved when the last project write did succeed.
   * @returns The note.
   */
  private editsNote(): string {
    const status = useAppStore.getState().status.dbSaveStatus
    return t(
      status === "saving" || status === "error"
        ? "app.error-boundary.edits-unsaved"
        : "app.error-boundary.edits-saved"
    )
  }

  /**
   * Renders the children, or the recovery screen after an error.
   * @returns The children, or the error screen with a Try again button.
   */
  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) return this.props.fallback
      const chunkFailed = CHUNK_LOAD_ERROR.test(this.state.error?.message ?? "")
      return (
        <div className="flex h-full flex-col items-center justify-center gap-4 bg-background p-8 text-center">
          <h1 className="text-xl font-semibold text-foreground">{t("app.error-boundary.something-went-wrong")}</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            {this.state.error?.message ?? t("app.error-boundary.unexpected")} {this.editsNote()}
          </p>
          <div className="flex gap-2">
            {!chunkFailed && (
              <Button
                variant="flat"
                color="accent"
                size="small"
                onClick={() => this.setState({ hasError: false, error: null })}
              >
                {t("app.error-boundary.try-again")}
              </Button>
            )}
            <Button
              variant={chunkFailed ? "flat" : "outlined"}
              color={chunkFailed ? "accent" : "neutral"}
              size="small"
              onClick={() => window.location.reload()}
            >
              {t("app.error-boundary.reload-app")}
            </Button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
