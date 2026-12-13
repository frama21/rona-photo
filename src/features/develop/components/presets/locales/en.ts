/**
 * English messages of `develop/components/presets`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "develop.profile.amount": "Amount",
  "develop.profile.hover": "Hover a profile to preview it",
  "develop.profile.raw-only": "Profiles apply to RAW photos only.",
  "develop.lut-panel.none": "None",
  "develop.lut-panel.import": "Import",
  "develop.lut-panel.confirm-remove": "Remove {file} from your LUTs? Photos that already use it keep their look.",
  "presets.presets-panel.all": "All",
  "presets.presets-panel.built-in": "Built-in",
  "presets.presets-panel.capture-the-current-develop":
    "Capture the current develop settings as a reusable preset.",
  "presets.presets-panel.confirm-delete": 'Delete preset "{name}"?',
  "presets.presets-panel.delete-preset": "Delete preset {name}",
  "presets.presets-panel.e-g-moody-portrait": "e.g. Moody Portrait",
  "presets.presets-panel.export-presets-to-file": "Export presets to file",
  "presets.presets-panel.folder": "Folder",
  "presets.presets-panel.hover-preset": "Hover a preset to preview",
  "presets.presets-panel.import-presets-from-file": "Import presets from file",
  "presets.presets-panel.included-panels": "Included panels",
  "presets.presets-panel.no-user-presets-yet": "No user presets yet. Click Save to create one.",
  "presets.presets-panel.preset-deleted": 'Deleted preset "{name}"',
  "presets.presets-panel.preset-import-failed": "Preset import failed",
  "presets.presets-panel.presets-exported": "Exported {count, plural, one {# preset} other {# presets}}",
  "presets.presets-panel.presets-imported":
    "Imported {count, plural, one {# preset} other {# presets}} from {format}",
  "presets.presets-panel.save": "Save",
  "presets.presets-panel.save-preset": "Save preset",
  "presets.presets-panel.user-presets": "User presets",
  "presets.presets-panel.default-folder": "My Presets"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_presets: typeof en
  }
}
