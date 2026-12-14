/**
 * English messages of `develop/components/history`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "history.history-panel.hover-state": "Hover a state to preview",
  "history.history-panel.import": "Import",
  "history.history-panel.no-image-open-in": "No image open in Develop.",
  "history.snapshots-list.confirm-delete": 'Delete snapshot "{name}"?',
  "history.snapshots-list.delete": "Delete snapshot {name}",
  "history.snapshots-list.e-g-before-b": "e.g. Before B&W conversion",
  "history.snapshots-list.new-snapshot": "New snapshot",
  "history.snapshots-list.hover-snapshot": "Hover a snapshot to preview",
  "history.snapshots-list.no-snapshots-yet": "No snapshots yet.",
  "history.snapshots-list.restore": "Restore snapshot {name}",
  "history.snapshots-list.save-the-current-edit": "Save the current edit state as a named snapshot."
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_history: typeof en
  }
}
