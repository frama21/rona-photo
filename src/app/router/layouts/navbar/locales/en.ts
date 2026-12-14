/**
 * English messages of `app/router/layouts/navbar`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "shell.top-navbar.application-mode": "Application mode",
  "shell.top-navbar.close-project": "Close project",
  "shell.top-navbar.collapse-sidebar": "Collapse sidebar",
  "shell.top-navbar.expand-sidebar": "Expand sidebar",
  "shell.top-navbar.available-for-folder-bound": "Available for folder-bound projects",
  "shell.top-navbar.project-menu": "Project menu",
  "shell.top-navbar.rename-project": "Rename project…",
  "shell.top-navbar.rename-project-title": "Rename project",
  "shell.top-navbar.project-name": "Project name",
  "shell.top-navbar.rename": "Rename",
  "shell.top-navbar.switch-project": "Switch project",
  "shell.top-navbar.no-other-projects": "No other projects",
  "shell.top-navbar.sidecars-unavailable": "Sidecars unavailable",
  "shell.top-navbar.import-photos": "Import photos…"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    app_router_layouts_navbar: typeof en
  }
}
