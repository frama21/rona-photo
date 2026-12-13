/**
 * English messages of `core`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "storage.idb-write-failed":
    "The browser would not store the file (private browsing blocks it). Use a normal window or Chrome/Edge with the OPFS storage. {reason}"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    core: typeof en
  }
}
