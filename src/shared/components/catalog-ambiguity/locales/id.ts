import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "catalog.ambiguous-title": "File mana yang dimaksud {path}?",
  "catalog.ambiguous-body": "Beberapa file tampak sama. Pilih file yang dimaksud entri ini.",
  "catalog.ambiguous-more": "{count, plural, other {# pertanyaan menunggu}}",
  "catalog.none-of-these": "Tidak satu pun",
  "catalog.decide-later": "Putuskan nanti",
  "catalog.use-file": "Pakai file ini"
}
