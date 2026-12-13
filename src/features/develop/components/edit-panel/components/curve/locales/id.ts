import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "develop.curve.graph": "Kurva {mode}",
  "develop.curve.point": "Titik {n} dari {count}",
  "develop.curve.point-value": "Masukan {input}, keluaran {output}",
  "develop.curve.readout": "Masukan {input} · Keluaran {output}",
  "develop.curve.hint": "Seret untuk menambah titik. Tekan titik dua kali untuk menghapusnya.",
  "develop.curve.hint-parametric": "Seret satu wilayah naik atau turun.",
  "develop.curve.splits": "Batas wilayah",
  "develop.curve.region-value": "{region} {value}"
}
