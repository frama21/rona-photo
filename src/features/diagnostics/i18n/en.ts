/**
 * English the diagnostics module's messages. Keys are `area.part.name`, never renamed (ADR-0007);
 * the catalogue is merged in app/i18n and typed through `MessageCatalog` (ADR-0020).
 */
export const en = {
  "diagnostics.dialog.building": "Preparing…",
  "diagnostics.dialog.copied": "Copied",
  "diagnostics.dialog.copy": "Copy",
  "diagnostics.dialog.copy-failed": "Could not copy. Select the text and copy it manually.",
  "diagnostics.dialog.description": "For a bug report. Nothing here is sent — review it, then copy it yourself.",
  "diagnostics.dialog.title": "Copy diagnostics"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    diagnostics: typeof en
  }
}
