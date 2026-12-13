/**
 * English the import module's messages. Keys are `area.part.name`, never renamed (ADR-0007);
 * the catalogue is merged in app/i18n and typed through `MessageCatalog` (ADR-0020).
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
  "import.import-dialog.import": "Import",
  "import.import-dialog.import-count": "{count, plural, one {Import # photo} other {Import # photos}}",
  "import.import-dialog.import-failed": "Import failed",
  "import.import-dialog.imported-photos": "Imported {count, plural, one {# photo} other {# photos}}",
  "import.import-dialog.importing-progress": "Importing {done} of {total}…",
  "import.import-dialog.importing-progress-seconds": "Importing {done} of {total}, about {seconds} s left",
  "import.import-dialog.importing-progress-minutes": "Importing {done} of {total}, about {minutes} min left",
  "import.import-dialog.import-cancelled":
    "Import cancelled — {count, plural, one {# photo} other {# photos}} kept",
  "import.import-dialog.rebuilding-progress": "Rebuilding previews {done} of {total}…",
  "import.import-dialog.prepare-progress": "Preparing photos for editing {done} of {total}…",
  "import.import-dialog.prepare-detail":
    "Your photos are ready to browse. This builds the full-quality data so they open and edit fast, and refreshes their thumbnails.",
  "import.import-dialog.prepare-paused":
    "Paused while you edit or another job runs. It continues when you are done.",
  "import.import-dialog.step-import": "Importing photos",
  "import.import-dialog.step-prepare": "Preparing photos for editing",
  "import.import-dialog.step-rebuild": "Rebuilding previews",
  "import.import-dialog.import-detail":
    "Reading each photo, its preview and details, and checking for duplicates. Photos appear in the Library as they are ready.",
  "import.import-dialog.import-now": "Now: {name}",
  "import.import-dialog.rebuild-detail":
    "Thumbnails and previews are kept in this browser, not in the project folder, so they are rebuilt from your originals.",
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
    "Supported: JPEG, PNG, WebP, TIFF, HEIC, AVIF, RAW (CR2/CR3, NEF, ARW, RAF, ORF, RW2, DNG…)",
  "import.import-dialog.unsupported-files": "{count, plural, one {# unsupported file} other {# unsupported files}}"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    import: typeof en
  }
}
