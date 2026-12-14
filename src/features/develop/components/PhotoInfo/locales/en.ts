/**
 * English messages of `develop/components/PhotoInfo`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "metadata.photo-info.camera-exposure": "Camera & Exposure",
  "metadata.photo-info.description": "Description",
  "metadata.photo-info.imported": "Imported",
  "metadata.photo-info.from": "From",
  "metadata.photo-info.path": "Path",
  "metadata.photo-info.type": "Type"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_PhotoInfo: typeof en
  }
}
