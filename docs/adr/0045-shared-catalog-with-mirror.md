# ADR-0045 — The shared catalog is read first; `.rona-db.json` stays a mirror

**Status:** Accepted · 2026-11-28 (E2-4; contract: `design-system/foundations/Katalog.mdx`, ADR-0027 still holds)

**Context.** RONA, NATA and KALA share `.creative-suite.json` in a project folder: rating, colour label, flag, keywords
and collections per file. Until now RONA kept them only in `.rona-db.json` (`images[]`, `collections`), in `.rona.json`
and in the XMP Rating/Label, so a rating set in NATA never showed in RONA. Older RONA versions must keep working.

**Decision.**

1. **Read.** On opening a folder project, a photo with a catalog entry (matched by folder-relative path) takes rating,
   label, flag and keywords from the catalog; catalog collections replace or join the project's (ids are shared). A photo
   with no entry keeps `images[]` (one-time migration, below).
2. **Write (mirror).** On every project save, rating/label/flag/keywords/collections go to the catalog **and** stay in
   `images[]`; `.rona.json` and the XMP Rating/Label are written exactly as before. The catalog write runs after the
   database write and never fails the save.
3. **Lazy entries.** An entry is created (with its fingerprint, size and mtime) the first time a photo has data worth
   sharing (non-default rating/label/flag/keywords) or belongs to a collection. At open, such photos with no entry are
   migrated at once. Only photos whose data changed since the last sync are written, so a stale RONA never overwrites a
   newer value NATA wrote meanwhile; the three-way `mergeCatalog` handles the rest.
4. **Mapping.** `none` ↔ `null` for flag and colour label; collection `imageIds` ↔ catalog `fileIds`; file identity is
   `relativePath` ↔ `path` (+ `fp`). Collection members the RONA folder does not hold are kept; a collection is deleted
   from the catalog only when RONA itself had seen it. Unknown top-level keys and `ext` are preserved.
5. **Safety.** Write = re-read, merge, `revision + 1`, previous valid file kept as `.creative-suite.json.bak`, one write at
   a time. A `corrupt` or `readonly` (newer schema) catalog is shown as far as it can be read, never written, and the
   user gets one info toast. OPFS-mode projects are unchanged (E2-10).

**Deleted elsewhere.** A RONA collection gets `catalogSynced: true` (additive, optional, in `.rona-db.json`) once it is
in the catalog. On open, a flagged collection that the catalog no longer has was deleted by another app and is removed
from RONA; it is not pushed back. A collection RONA created that was never synced has no flag and is pushed as usual.

**Members imported after open.** Catalog members whose files are unknown on open (for example new files in `Good/`) are
mapped only once those files are imported, so right after importing them on open RONA re-runs the catalog adoption
(`adoptCatalogAfterImport`) before the user can edit the collection; otherwise the edit would drop them from the catalog.

**Collections are merged three ways (2026-11-29).** RONA keeps, per collection, its name and members as they were at
the last sync (the base). A sync takes another app's changes (rename, members added or taken out, a deleted collection)
into the project and sends only what RONA changed since the base; a member RONA does not hold as a photo is never
dropped. Syncs run one at a time, and a collection whose copy handed to a sync differs from the project's (edited while
the save waited) is left for the next sync, so an outdated copy is never read as the user taking members out. Sync state
belongs to the folder it was opened for: a sync that ends after another project was opened leaves it alone. A recent
project re-links moved files and imports the files its folder gained (`openProjectWithNewFiles`), then adopts the
catalog again.

**Matching on open.** A catalog path that still exists stays (a `missing` mark is cleared); a lost path is looked up by
fingerprint among the folder tree's media files (only files of the same size are read): one match updates the path, none
marks the entry `missing` (metadata kept), several open the ambiguity dialog (one at a time; "Decide later" asks again at
the next open). A `readonly` or `corrupt` catalog gives one info toast, however the project was opened.

**Damaged catalog, other apps, OPFS (2026-11-29, E2-8, E2-9, E2-10).** A `corrupt` catalog is never written; the banner
action quarantines the file as `.creative-suite.corrupt-<time>.json`, then restores a valid `.bak` or removes the file so
the next sync writes a new one (`recoverCatalog`, serialised with catalog writes). A `visibilitychange` to visible runs
`refreshCatalog`: a sync that adopts other apps' changes, and a toast when the revision moved and the writer is another
app. An OPFS project's catalog lives in its OPFS folder (`storage.opfsProjectDir`), photos are fingerprinted from
`originals/`. `FileSystemHandle.move()` is not used anywhere in RONA; if it is ever needed, Chrome Android throws
`InvalidStateError`, so fall back to copy-then-delete.

**File source (2026-11-29, E3-5).** A catalog file entry may carry `source: { path, fp, app }`: the file was made from
another file by `app`; `path` and `fp` are the source's at that time, and the link is kept even when the source is gone.
It is additive in schema 1 (validated like the design-system reference, merged per field like the others). RONA writes it
when an export lands inside the project folder ("Same as source", or a chosen folder `resolve()`d inside the project
root): `recordExportedFile` goes through `updateCatalog` (the one serialized writer) and creates an entry for the new file
(project-relative path, its fingerprint, size, mtime, `source` = the original's path and fingerprint with `rona-photo`),
copying the original's rating, label, flag and keywords once. A re-export to the same path updates `fp`, size, mtime and
`source` and leaves the marks alone, so what the user changed on the export stays. Downloads and folders outside the
project write nothing. When the export is imported (it shows up as a new file on the next open), it takes its marks from
that entry like any file, and `source` is mirrored into `ImageRecord.source` (always following the catalog, never edited in
RONA) for the "From" row of the info panel (`name.jpg · RONA`, title = the full path).

**Consequences.** `images[]` and the catalog can differ only transiently; on open the catalog wins. The fingerprint code
is a copy of NATA's (the contract is `fingerprint-cases.json`). Tests: `src/shared/tests/unit/catalog-sync.test.ts`.
