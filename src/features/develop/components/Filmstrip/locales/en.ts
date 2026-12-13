/**
 * English messages of `develop/components/Filmstrip`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "develop.filmstrip.filmstrip": "Filmstrip",
  "develop.filmstrip.hide-filmstrip": "Hide filmstrip",
  "develop.filmstrip.no-photos-match-the": "No photos match the current filter",
  "develop.filmstrip.scroll-filmstrip-left": "Scroll filmstrip left",
  "develop.filmstrip.scroll-filmstrip-right": "Scroll filmstrip right",
  "develop.filmstrip.show-filmstrip": "Show filmstrip"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_Filmstrip: typeof en
  }
}
