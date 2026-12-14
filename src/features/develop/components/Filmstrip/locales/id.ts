import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "develop.filmstrip.filmstrip": "Filmstrip",
  "develop.filmstrip.hide-filmstrip": "Sembunyikan filmstrip",
  "develop.filmstrip.no-photos-match-the": "Tidak ada foto yang cocok dengan filter saat ini",
  "develop.filmstrip.scroll-filmstrip-left": "Geser filmstrip ke kiri",
  "develop.filmstrip.scroll-filmstrip-right": "Geser filmstrip ke kanan",
  "develop.filmstrip.show-filmstrip": "Tampilkan filmstrip"
}
