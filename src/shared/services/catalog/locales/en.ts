/**
 * English messages of `shared/services/catalog`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "catalog.confirm-delete.confirm": "Permanently delete {subject} from disk?",
  "catalog.confirm-delete.description":
    "The original file is erased from your drive along with its RONA sidecars. This cannot be undone.",
  "catalog.batch-undo.undone": "Undone, {count, plural, one {# photo} other {# photos}} restored",
  "catalog.confirm-delete.delete-failed": "Delete failed",
  "catalog.remove-undo.removed": "Removed {count, plural, one {# photo} other {# photos}} from the catalog",
  "catalog.remove-undo.restored": "Restored {count, plural, one {# photo} other {# photos}}",
  "catalog.confirm-delete.deleted-from-disk": "Deleted {count, plural, one {# photo} other {# photos}} from disk",
  "catalog.confirm-delete.nothing-was-deleted": "Nothing was deleted",
  "catalog.confirm-delete.some-failed":
    "{count, plural, one {# could not be deleted and stayed in the catalog.} other {# could not be deleted and stayed in the catalog.}}",
  "operation.deleting": "Deleting {count, plural, one {# photo} other {# photos}}…",
  "import.import-dialog.importing-progress": "Importing {done} of {total}…",
  "import.import-dialog.importing-progress-seconds": "Importing {done} of {total}, about {seconds} s left",
  "import.import-dialog.importing-progress-minutes": "Importing {done} of {total}, about {minutes} min left",
  "import.import-dialog.rebuilding-progress": "Rebuilding previews {done} of {total}…",
  "import.import-dialog.step-import": "Importing photos",
  "import.import-dialog.step-prepare": "Preparing photos for editing",
  "import.import-dialog.step-rebuild": "Rebuilding previews",
  "import.import-dialog.import-detail":
    "Reading each photo, its preview and details, and checking for duplicates. Photos appear in the Library as they are ready.",
  "import.import-dialog.import-now": "Now: {name}",
  "import.import-dialog.rebuild-detail":
    "Thumbnails and previews are kept in this browser, not in the project folder, so they are rebuilt from your originals.",
  "catalog.limit-toast":
    "{count, plural, one {# file was not imported} other {# files were not imported}} (limit {limit})",
  "catalog.recovered-toast": "Catalog restored",
  "catalog.fresh-toast": "New catalog started",
  "catalog.recover-failed-toast": "The catalog could not be restored.",
  "project.updated-outside-toast": "Project updated outside {app}"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    shared_services_catalog: typeof en
  }
}
