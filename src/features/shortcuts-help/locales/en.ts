/**
 * English messages of `shortcuts-help`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "shortcuts.shortcuts-help-dialog.click-a-shortcut-to":
    "Click a shortcut to rebind it, then press the new keys. Develop-only shortcuts apply in the Develop view.",
  "shortcuts.shortcuts-help-dialog.keyboard-shortcuts": "Keyboard shortcuts"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    shortcutsHelp: typeof en
  }
}
