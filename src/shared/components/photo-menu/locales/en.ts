/**
 * English messages of `shared/components/photo-menu`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "catalog.batch-undo.synced": "Synced {count, plural, one {# photo} other {# photos}} from {name}",
  "library.reorder.in-collection": "Order in collection",
  "metadata.color-label.blue": "Blue",
  "metadata.color-label.custom": "Custom",
  "metadata.color-label.green": "Green",
  "metadata.color-label.none": "None",
  "metadata.color-label.purple": "Purple",
  "metadata.color-label.red": "Red",
  "metadata.color-label.yellow": "Yellow",
  "metadata.photo-menu-items.add-to-collection": "Add to collection",
  "metadata.photo-menu-items.delete-from-disk": "Delete from disk…",
  "metadata.photo-menu-items.edit-in-develop": "Edit in Develop",
  "metadata.photo-menu-items.enhancement": "Enhancement",
  "metadata.photo-menu-items.enhancement-count": "Enhancement ({count})",
  "metadata.photo-menu-items.no-collections": "No collections",
  "metadata.photo-menu-items.no-rating": "No rating",
  "metadata.photo-menu-items.raw-only": "RAW only",
  "metadata.photo-menu-items.remove-from-catalog": "Remove from catalog",
  "metadata.photo-menu-items.subject-many": "{count} photos",
  "metadata.photo-menu-items.subject-one": "“{name}”",
  "metadata.photo-menu-items.sync-settings-from-active": "Sync settings from active"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    shared_photoMenu: typeof en
  }
}
