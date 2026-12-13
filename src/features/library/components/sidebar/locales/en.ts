/**
 * English messages of `library/components/sidebar`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "library.catalog-sidebar.catalog-sidebar": "Catalog sidebar",
  "library.catalog-sidebar.close-catalog": "Close catalog",
  "library.collections-section.add-selected": "Add {count} selected",
  "library.collections-section.collection-name": "Collection name",
  "library.collections-section.confirm-delete": "Delete collection “{name}”?",
  "library.collections-section.confirm-delete-description": "The photos stay in your catalog.",
  "library.collections-section.new-collection": "New collection",
  "library.collections-section.new-collection-name": "New collection name",
  "library.collections-section.no-collections-yet": "No collections yet",
  "library.collections-section.rename": "Rename",
  "library.collections-section.rename-collection": "Rename collection",
  "library.delete-rejected-button.label": "Delete {count} rejected from disk…",
  "library.delete-rejected-button.subject": "{count, plural, one {# rejected photo} other {# rejected photos}}",
  "library.filters-section.all": "All",
  "library.filters-section.file-type": "File type",
  "library.filters-section.file-type-filter": "File type filter",
  "library.filters-section.filter-by-color-label": "Filter by color label",
  "library.filters-section.filter-by-flag": "Filter by flag",
  "library.filters-section.filter-color": "Filter {color} label",
  "library.filters-section.filters": "Filters",
  "library.filters-section.hide-rejected": "Hide rejected",
  "library.filters-section.labels": "Labels",
  "library.filters-section.min-rating": "Min rating",
  "library.filters-section.non-raw": "Non-RAW",
  "library.filters-section.raw": "RAW",
  "library.keywords-section.collapse": "Collapse keyword {name}",
  "library.keywords-section.expand": "Expand keyword {name}",
  "library.keywords-section.no-keywords-yet": "No keywords yet",
  "library.smart-collections-section.add-rule": "Add rule",
  "library.smart-collections-section.confirm-delete": "Delete smart collection “{name}”?",
  "library.smart-collections-section.confirm-delete-description":
    "Only the rule is removed. No photos are deleted.",
  "library.smart-collections-section.match-all": "Match all",
  "library.smart-collections-section.match-any": "Match any",
  "library.smart-collections-section.match-mode": "Match mode",
  "library.smart-collections-section.new-smart-collection": "New smart collection",
  "library.smart-collections-section.new-smart-collection-2": "New smart collection",
  "library.smart-collections-section.no-smart-collections": "No smart collections",
  "library.smart-collections-section.photos-matching-the-rules":
    "Photos matching the rules below are included automatically.",
  "library.smart-collections-section.rule-field": "Rule {number} field",
  "library.smart-collections-section.rule-operator": "Rule {number} operator",
  "library.smart-collections-section.rule-value": "Rule {number} value",
  "library.smart-collections-section.smart-collection-name": "Smart collection name",
  "library.smart-collections-section.true-false": "true / false",
  "library.smart-collections-section.value": "Value"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    library_sidebar: typeof en
  }
}
