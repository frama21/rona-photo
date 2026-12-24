/**
 * English messages of `import`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "import.import-dialog.add-photos-to-your": "Add photos to your catalog from files or folders.",
  "import.import-dialog.clear-staged-files": "Clear staged files",
  "import.import-dialog.could-not-read-some": "Could not read some dropped items",
  "import.import-dialog.could-not-read-the": "Could not read the selected folder",
  "import.import-dialog.create-project": "Create project",
  "import.import-dialog.don-t-import-suspected": "Don't import suspected duplicates",
  "import.import-dialog.don-t-import-suspected.hint": "Skips photos that look like ones already in the project.",
  "import.import-dialog.drag-drop-photos-or": "Drag & drop photos or folders here",
  "import.import-dialog.drop-photos-or-folders": "Drop photos or folders here, or press Enter to browse files",
  "import.import-dialog.duplicates-skipped":
    "{count, plural, one {# suspected duplicate skipped} other {# suspected duplicates skipped}}",
  "import.import-dialog.failed-count": "{count} failed",
  "import.import-dialog.folder-not-writable": "The project folder cannot be written to",
  "import.import-dialog.import": "Import",
  "import.import-dialog.import-count": "{count, plural, one {Import # photo} other {Import # photos}}",
  "import.import-dialog.import-failed": "Import failed",
  "import.import-dialog.imported-photos": "Imported {count, plural, one {# photo} other {# photos}}",
  "import.import-dialog.import-cancelled":
    "Import cancelled — {count, plural, one {# photo} other {# photos}} kept",
  "import.import-dialog.importing": "Importing…",
  "import.import-dialog.include-subfolders": "Include subfolders",
  "import.import-dialog.include-subfolders.hint": "Also adds photos from folders inside the one you picked.",
  "import.import-dialog.no-importable-photos-found": "No importable photos found in that folder",
  "import.import-dialog.no-project-is-open": "No project is open. Create one to start importing.",
  "import.import-dialog.or": "— or —",
  "import.import-dialog.project-my-photos-created": 'Project "My Photos" created',
  "import.import-dialog.raw-cataloged":
    "{count, plural, one {# RAW file cataloged} other {# RAW files cataloged}} — RAW decoding lands in Phase 3",
  "import.import-dialog.read-edits-from-xmp": "Read edits from .xmp / .rona.json sidecars",
  "import.import-dialog.read-edits-from-xmp.hint": "Brings back edits saved next to each photo.",
  "import.import-dialog.ready": "{count, plural, one {# photo ready to import} other {# photos ready to import}}",
  "import.import-dialog.select-folder": "Select folder…",
  "import.import-dialog.select-from-computer": "Select from computer",
  "import.import-dialog.select-from-device": "Select from device",
  "import.import-dialog.supported-jpeg-png-webp":
    "Supported: JPEG, PNG, WebP, TIFF, HEIC, AVIF, JPEG XL, JPEG 2000, RAW (CR2/CR3, NEF, ARW, RAF, ORF, RW2, DNG…)",
  "import.import-dialog.unsupported-files": "{count, plural, one {# unsupported file} other {# unsupported files}}"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    import: typeof en
  }
}
