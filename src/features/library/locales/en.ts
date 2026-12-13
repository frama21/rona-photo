/**
 * English messages of `library`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "library.filters-section.reset-filters": "Reset filters",
  "library.library-page.photo-library": "Photo library",
  "library.reorder.bottom": "Move to bottom",
  "library.reorder.down": "Move down",
  "library.reorder.moved": "{name} moved to position {position} of {total}",
  "library.reorder.top": "Move to top",
  "library.reorder.up": "Move up",
  "library.smart-builtin.picks": "Picks",
  "library.smart-builtin.four-plus-stars": "4+ stars",
  "library.smart-builtin.high-iso": "High ISO (3200+)",
  "library.smart-builtin.edited": "Edited",
  "library.selection-bar.copy-edit": "Copy edit",
  "library.selection-bar.paste-edit": "Paste edit",
  "library.selection-bar.edit-copied": "Edit copied",
  "library.selection-bar.edit-pasted": "Edit pasted, {count, plural, one {# photo} other {# photos}}",
  "library.selection-bar.remove": "Remove",
  "library.selection-bar.confirm-remove-description":
    "The files stay on your drive. Only the catalog entry is removed.",
  "library.smart-rules.field-israw": "Is RAW",
  "library.smart-rules.field-keyword": "Keyword",
  "library.smart-rules.field-processed": "Processed",
  "library.smart-rules.op-contains": "contains",
  "library.smart-rules.op-eq": "is",
  "library.smart-rules.op-gt": ">",
  "library.smart-rules.op-gte": "≥",
  "library.smart-rules.op-lt": "<",
  "library.smart-rules.op-lte": "≤",
  "library.smart-rules.op-neq": "is not",
  "common.file-name": "File name",
  "common.preview-unavailable": "Preview unavailable"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    library: typeof en
  }
}
