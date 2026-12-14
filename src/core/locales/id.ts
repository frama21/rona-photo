import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "storage.idb-write-failed":
    "Peramban tidak mau menyimpan file (mode privat memblokirnya). Pakai jendela biasa, atau Chrome/Edge dengan penyimpanan OPFS. {reason}"
}
