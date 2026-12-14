/**
 * English messages of `shared/components/catalog-ambiguity`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "catalog.ambiguous-title": "Which file is {path}?",
  "catalog.ambiguous-body": "Several files look the same. Pick the one this entry belongs to.",
  "catalog.ambiguous-more": "{count, plural, one {# question is waiting} other {# questions are waiting}}",
  "catalog.none-of-these": "None of these",
  "catalog.decide-later": "Decide later",
  "catalog.use-file": "Use this file"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    shared_catalogAmbiguity: typeof en
  }
}
