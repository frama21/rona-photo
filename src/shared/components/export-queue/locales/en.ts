/**
 * English messages of `shared/components/export-queue`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "common.export-queue.title-running": "Exporting",
  "common.export-queue.title-done": "Exports ready",
  "common.export-queue.dismiss": "Close and delete unsaved exports",
  "common.export-queue.retry-failed": "Retry failed",
  "common.export-queue.share-next": "Share next ({count} left)",
  "common.export-queue.share": "Share",
  "common.export-queue.share-file": "Share {name}",
  "common.export-queue.saved": "Saved",
  "common.export-queue.files": "Exported photos",
  "common.export-queue.delivered": "{name} shared",
  "common.export-queue.storage-tight":
    "Storage is almost full ({mb} MB used): share the finished photos to free space."
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    shared_exportQueue: typeof en
  }
}
