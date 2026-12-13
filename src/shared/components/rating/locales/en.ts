/**
 * English messages of `shared/components/rating`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "catalog.no-label": "No color",
  "catalog.flag-none": "None",
  "common.label": "Label",
  "metadata.describe-photo.ai-enhanced": "AI enhanced",
  "metadata.describe-photo.picked": "picked",
  "metadata.describe-photo.rejected": "rejected",
  "metadata.describe-photo.stars": "{count, plural, one {# star} other {# stars}}",
  "metadata.rating-stars.of-five": "{rating} of 5 stars",
  "metadata.rating-stars.rate": "Rate {count, plural, one {# star} other {# stars}}",
  "metadata.rating-stars.set-rating": "Set rating"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    shared_rating: typeof en
  }
}
