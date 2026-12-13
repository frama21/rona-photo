/**
 * English messages of `develop/components/histogram`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "develop.exif-readout.exposure-of-the-active": "Exposure of the active photo",
  "develop.exif-readout.no-exposure-exif": "No exposure EXIF",
  "develop.histogram-summary.highlights-clipped": "Highlights are clipped",
  "develop.histogram-summary.highlights-ok": "no highlight clipping",
  "develop.histogram-summary.no-data": "No image data",
  "develop.histogram-summary.shadows-clipped": "Shadows are clipped",
  "develop.histogram-summary.shadows-ok": "no shadow clipping",
  "develop.histogram-widget.channel-blue": "Blue",
  "develop.histogram-widget.channel-green": "Green",
  "develop.histogram-widget.channel-red": "Red",
  "develop.histogram-widget.highlight-clipping": "Highlight clipping",
  "develop.histogram-widget.histogram": "Histogram",
  "develop.histogram-widget.no-histogram-data": "No histogram data",
  "develop.histogram-widget.shadow-clipping": "Shadow clipping",
  "develop.histogram-zones.tonal-zones": "Tonal zones",
  "develop.histogram-zones.zone": "{zone} (histogram zone)"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_histogram: typeof en
  }
}
