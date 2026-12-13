import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "develop.exif-readout.exposure-of-the-active": "Eksposur foto aktif",
  "develop.exif-readout.no-exposure-exif": "Tidak ada EXIF eksposur",
  "develop.histogram-summary.highlights-clipped": "Highlight terpotong",
  "develop.histogram-summary.highlights-ok": "tidak ada highlight terpotong",
  "develop.histogram-summary.no-data": "Tidak ada data gambar",
  "develop.histogram-summary.shadows-clipped": "Shadow terpotong",
  "develop.histogram-summary.shadows-ok": "tidak ada shadow terpotong",
  "develop.histogram-widget.channel-blue": "Biru",
  "develop.histogram-widget.channel-green": "Hijau",
  "develop.histogram-widget.channel-red": "Merah",
  "develop.histogram-widget.highlight-clipping": "Highlight terpotong",
  "develop.histogram-widget.histogram": "Histogram",
  "develop.histogram-widget.no-histogram-data": "Tidak ada data histogram",
  "develop.histogram-widget.shadow-clipping": "Shadow terpotong",
  "develop.histogram-zones.tonal-zones": "Zona tonal",
  "develop.histogram-zones.zone": "{zone} (zona histogram)"
}
