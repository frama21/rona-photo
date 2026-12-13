/**
 * English messages of `develop/components/left-panel`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "develop.develop-left-panel.navigator": "Navigator",
  "develop.develop-left-panel.navigator-snapshots-history-and": "Navigator, snapshots, history and info",
  "develop.develop-left-panel.no-photo-open": "No photo open.",
  "develop.develop-left-panel.sets": "Sets",
  "develop.navigator-mini.no-image-open": "No image open.",
  "develop.navigator-mini.photo-navigator": "Photo navigator",
  "develop.zoom-controls.fit": "Fit"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_leftPanel: typeof en
  }
}
