import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "catalog.no-label": "Tanpa warna",
  "catalog.flag-none": "Tidak ada",
  "common.label": "Label",
  "metadata.describe-photo.ai-enhanced": "ditingkatkan AI",
  "metadata.describe-photo.picked": "terpilih",
  "metadata.describe-photo.rejected": "ditolak",
  "metadata.describe-photo.stars": "{count, plural, other {# bintang}}",
  "metadata.rating-stars.of-five": "{rating} dari 5 bintang",
  "metadata.rating-stars.rate": "Beri {count, plural, other {# bintang}}",
  "metadata.rating-stars.set-rating": "Atur rating"
}
