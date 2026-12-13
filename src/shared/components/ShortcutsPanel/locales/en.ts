/**
 * English messages of `shared/components/ShortcutsPanel`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "shortcuts.shortcuts-help-dialog.conflict": "“{action}” cannot use that key: it already belongs to “{other}”.",
  "shortcuts.shortcuts-help-dialog.custom": "(custom)",
  "shortcuts.shortcuts-help-dialog.single-key": "Single-key shortcuts",
  "shortcuts.shortcuts-help-dialog.single-key-note":
    "Letters and digits such as G, P or 3. Turn off if they trigger by accident (for example with speech input); Ctrl/Cmd shortcuts and arrows stay.",
  "shortcuts.shortcuts-help-dialog.or": "or",
  "shortcuts.shortcuts-help-dialog.press-keys-esc": "Press keys… (Esc)",
  "shortcuts.shortcuts-help-dialog.rebind": "Rebind {action}",
  "shortcuts.shortcuts-help-dialog.reset-shortcuts-to-defaults": "Reset shortcuts to defaults",
  "shortcuts.group.editing": "Editing",
  "shortcuts.group.flags": "Flags",
  "shortcuts.group.rating": "Rating",
  "shortcuts.group.tools": "Tools",
  "shortcuts.group.views": "Views"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    shared_ShortcutsPanel: typeof en
  }
}
