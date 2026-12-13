import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "develop.adjustment-panel.confirm-reset": "Atur ulang semua pengaturan untuk foto ini?",
  "develop.adjustment-panel.reset-all": "Atur ulang semua",
  "develop.adjustment-panel.snapshot": "Snapshot",
  "develop.adjustment-panel.snapshot-created": 'Snapshot "{name}" dibuat',
  "develop.adjustment-panel.snapshot-name": "Nama snapshot",
  "develop.adjustment-slider.reset": "Atur ulang {label}",
  "develop.adjustment-slider.value": "Nilai {label}",
  "develop.color-wheel.field": "{field} {label}",
  "develop.color-wheel.field-hue": "rona",
  "develop.color-wheel.field-lum": "luminansi",
  "develop.color-wheel.field-sat": "saturasi",
  "develop.color-wheel.hue-saturation": "Rona dan saturasi {label}",
  "develop.color-wheel.luminance": "Luminansi {label}",
  "develop.crop-panel.field-height": "Tinggi",
  "develop.crop-panel.field-width": "Lebar",
  "develop.crop-panel.field-x": "X",
  "develop.crop-panel.field-y": "Y",
  "develop.curve.reset": "Atur ulang {mode}",
  "develop.profile.rona-color": "RONA Color",
  "develop.profile.rona-color-matched": "RONA Color, sesuai kamera",
  "develop.profile.rona-neutral": "RONA Neutral",
  "develop.profile.linear": "Linier",
  "develop.panel-registry.color-mix": "Campuran warna",
  "develop.panel-registry.grading": "Grading",
  "develop.panel.geometry": "Geometri",
  "develop.panel.hsl": "HSL",
  "develop.adjustment-panel.snapshot-save": "Simpan"
}
