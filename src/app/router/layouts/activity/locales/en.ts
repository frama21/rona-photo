/**
 * English messages of `app/router/layouts/activity`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "shell.activity.title": "Activity",
  "shell.activity.hide-details": "Hide details",
  "shell.activity.show-details": "Show details",
  "shell.activity.failed": "{operation} failed",
  "shell.activity.dismiss": "Dismiss"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    app_router_layouts_activity: typeof en
  }
}
