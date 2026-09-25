/**
 * English the preset-sync module's messages. Keys are `area.part.name`, never renamed (ADR-0007);
 * the catalogue is merged in app/i18n and typed through `MessageCatalog` (ADR-0020).
 */
export const en = {
  "presets.sync-settings-dialog.copy-develop-settings-from":
    "Copy develop settings from the active photo to the other selected photos.",
  "presets.sync-settings-dialog.could-not-match-exposures": "Could not match exposures",
  "presets.sync-settings-dialog.exposure-matched":
    "Exposure matched on {count, plural, one {# photo} other {# photos}}",
  "presets.sync-settings-dialog.match": "Match",
  "presets.sync-settings-dialog.match-total-exposures": "Match Total Exposures",
  "presets.sync-settings-dialog.matching-reads-shutter-aperture":
    "Matching reads shutter, aperture and ISO from EXIF, and these photos have none.",
  "presets.sync-settings-dialog.no-active-photo-selected": "No active photo selected.",
  "presets.sync-settings-dialog.offsets-exposure-so-every":
    "Offsets Exposure so every photo matches the source’s brightness, using the shutter, aperture and ISO each was shot at.",
  "presets.sync-settings-dialog.panels-applied":
    "{panels, plural, one {# panel} other {# panels}} applied to {photos, plural, one {# photo} other {# photos}}.",
  "presets.sync-settings-dialog.settings-synchronized": "Settings synchronized",
  "presets.sync-settings-dialog.skipped-no-exif": "{count} skipped — no shutter/aperture/ISO in EXIF.",
  "presets.sync-settings-dialog.source-photo": "Source photo",
  "presets.sync-settings-dialog.sync": "Sync",
  "presets.sync-settings-dialog.sync-count": "{count, plural, one {Sync # Photo} other {Sync # Photos}}",
  "presets.sync-settings-dialog.sync-settings": "Sync Settings",
  "presets.sync-settings-dialog.targets": "{count, plural, one {# selected photo} other {# selected photos}}"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    "preset-sync": typeof en
  }
}
