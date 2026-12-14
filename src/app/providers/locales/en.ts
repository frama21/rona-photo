/**
 * English messages of `app/providers`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "app.route-error.body": "Something went wrong while showing it. The rest of the app still works.",
  "app.route-error.chunk-body":
    "The code for this screen could not be downloaded. Check your connection, then reload.",
  "app.route-error.title": "This screen could not be shown",
  "app.error-boundary.edits-saved": "Your edits are saved locally and will be restored.",
  "app.error-boundary.edits-unsaved": "Your latest edits may not have been saved yet.",
  "app.error-boundary.reload-app": "Reload app",
  "app.error-boundary.try-again": "Try again",
  "app.error-boundary.unexpected": "An unexpected error occurred."
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    app_providers: typeof en
  }
}
