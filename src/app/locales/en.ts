/**
 * English messages of `app`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "app.app.lights-out-press-l": "Lights out — press L to exit",
  "app.app.opening-workspace": "Opening workspace",
  "app.app.turn-the-lights-back": "Turn the lights back on",
  "app.export-crash.title": "The last export did not finish",
  "app.pwa.offline": "You're offline",
  "app.pwa.offline-note": "Editing keeps working; your photos never needed the network.",
  "app.pwa.offline-ready": "Ready to work offline",
  "app.pwa.offline-ready-note": "RONA is installed on this device and opens without a connection.",
  "app.pwa.online": "Back online",
  "app.pwa.update-available": "A new version of RONA is available",
  "app.pwa.update-note": "Your work is saved. Update now, or it installs when you close this project.",
  "app.pwa.update-now": "Update now",
  "app.pwa.updated": "RONA updated to v{version}",
  "app.error-boundary.something-went-wrong": "Something went wrong",
  "operation.cancelling": "Cancelling…",
  "settings.resolution.1280": "1280 px — fastest",
  "settings.resolution.1920": "1920 px — balanced",
  "settings.resolution.2560": "2560 px — sharper",
  "settings.resolution.3840": "3840 px — 4K displays",
  "catalog.read-only-toast":
    "Shared catalog is read-only: it was written by a newer version or is unreadable. Ratings and labels will not be saved to it.",
  "catalog.updated-by-toast": "Catalog updated by {app}",
  "mcp.connected-toast": "AI agent connected",
  "mcp.disconnected-toast": "AI agent disconnected"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    app: typeof en
  }
}
