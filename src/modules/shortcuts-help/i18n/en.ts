/**
 * English the shortcuts-help module's messages. Keys are `area.part.name`, never renamed (ADR-0007);
 * the catalogue is merged in app/i18n and typed through `MessageCatalog` (ADR-0020).
 */
export const en = {
  "shortcuts.shortcuts-help-dialog.click-a-shortcut-to":
    "Click a shortcut to rebind it, then press the new keys. Develop-only shortcuts apply in the Develop view.",
  "shortcuts.shortcuts-help-dialog.conflict": "“{action}” cannot use that key: it already belongs to “{other}”.",
  "shortcuts.shortcuts-help-dialog.custom": "· custom",
  "shortcuts.shortcuts-help-dialog.keyboard-shortcuts": "Keyboard Shortcuts",
  "shortcuts.shortcuts-help-dialog.single-key": "Single-key shortcuts",
  "shortcuts.shortcuts-help-dialog.single-key-note":
    "Letters and digits such as G, P or 3. Turn off if they trigger by accident (for example with speech input); Ctrl/Cmd shortcuts and arrows stay.",
  "shortcuts.shortcuts-help-dialog.or": "or",
  "shortcuts.shortcuts-help-dialog.press-keys-esc": "Press keys… (Esc)",
  "shortcuts.shortcuts-help-dialog.rebind": "Rebind {action}",
  "shortcuts.shortcuts-help-dialog.reset-shortcuts-to-defaults": "Reset shortcuts to defaults"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    "shortcuts-help": typeof en
  }
}
