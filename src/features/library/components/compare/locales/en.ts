/**
 * English messages of `library/components/compare`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "compare.compare-view.back-to-grid": "Back to grid",
  "compare.compare-view.base": "Base: {name}",
  "compare.compare-view.compare-mode": "Compare mode",
  "compare.compare-view.drag-the-divider-to": "Drag the divider to reveal each photo",
  "compare.compare-view.eliminate": "Eliminate {name}",
  "compare.compare-view.hint-eliminate": "Compare — eliminate photos until one winner remains",
  "compare.compare-view.hint-overlay": "Compare — overlay two photos to spot differences",
  "compare.compare-view.left": "Left: {name}",
  "compare.compare-view.overlay": "Overlay",
  "compare.compare-view.overlay-mode": "Overlay mode",
  "compare.compare-view.overlay-split-position": "Overlay split position",
  "compare.compare-view.preview-unavailable": "Preview unavailable — {name}",
  "compare.compare-view.right": "Right: {name}",
  "compare.compare-view.side-by-side": "Side by side",
  "compare.compare-view.side-by-side-mode": "Side by side mode",
  "compare.compare-view.split": "Split",
  "compare.compare-view.toggle-split-swipe-mode": "Toggle split swipe mode",
  "compare.compare-view.top": "Top: {name}",
  "compare.compare-view.winner": "Winner: {name}"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    library_compare: typeof en
  }
}
