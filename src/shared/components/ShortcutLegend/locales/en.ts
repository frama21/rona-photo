/**
 * English messages of `shared/components/ShortcutLegend`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "common.shortcut-legend.label": "Shortcuts",
  "common.shortcut-legend.or": "or",
  "common.shortcut-legend.rate": "Rate",
  "common.shortcut-legend.flag": "Flag",
  "common.shortcut-legend.loupe": "Loupe",
  "common.shortcut-legend.develop": "Develop",
  "common.shortcut-legend.fullscreen": "Full screen",
  "common.shortcut-legend.crop": "Crop",
  "common.shortcut-legend.before-after": "Before/after",
  "common.shortcut-legend.fit": "Fit",
  "common.shortcut-legend.photos": "Previous/next photo",
  "common.shortcut-legend.grid": "Grid"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    shared_ShortcutLegend: typeof en
  }
}
