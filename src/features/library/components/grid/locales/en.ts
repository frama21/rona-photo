/**
 * English messages of `library/components/grid`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "library.image-grid.clear": "Clear selection",
  "library.image-grid.compare-view-select-2": "Compare view (select 2–4 photos)",
  "library.image-grid.collection-empty": "This collection is empty",
  "library.image-grid.collection-empty-hint": "Drag photos here or use Add to collection.",
  "library.image-grid.open-catalog": "Open catalog",
  "library.image-grid.get-started": "Import photos to get started",
  "library.image-grid.grid-view": "Grid view",
  "library.image-grid.no-match": "No photos match",
  "library.image-grid.photo-grid": "Photo grid",
  "library.image-grid.results": "{count, plural, =0 {No photos match} one {# photo shown} other {# photos shown}}",
  "library.image-grid.select": "Select",
  "library.image-grid.selected": "selected",
  "library.image-grid.sort-ascending": "Sort ascending",
  "library.image-grid.sort-by": "Sort by",
  "library.image-grid.sort-capturedate": "Capture date",
  "library.image-grid.sort-creationdate": "Creation date",
  "library.image-grid.sort-descending": "Sort descending",
  "library.image-grid.sort-edittime": "Edit time",
  "library.image-grid.sort-importdate": "Import date",
  "library.image-grid.sort-lastmodified": "Last modified",
  "library.image-grid.thumbnail-size": "Thumbnail size",
  "library.image-grid.view-mode": "View mode",
  "library.search-field.search-photos": "Search photos…",
  "library.search-field.search-photos-2": "Search photos",
  "common.raw": "RAW"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    library_grid: typeof en
  }
}
