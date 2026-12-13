/**
 * English messages of `app/router`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "app.router.back-to-projects": "Back to projects",
  "app.router.resume-body":
    "This project lives in a folder on your computer. Your browser needs your permission again before RONA can reopen it.",
  "app.router.resume-button": "Allow access and resume",
  "app.router.resume-title": "Resume project",
  "shell.save-status.failed": "Save failed",
  "shell.save-status.ready": "Ready",
  "shell.save-status.saved": "Saved",
  "shell.save-status.saving": "Saving…",
  "shell.status-bar.cancel-operation": "Cancel {operation}",
  "shell.status-bar.status-bar": "Status bar"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    app_router: typeof en
  }
}
