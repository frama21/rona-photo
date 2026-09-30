# ADR-0027 — The folder's database is the source of truth; reconcile, never rebuild; write safely

**Status:** Accepted · 2026-09-30 (fixes a data-loss bug in "Open folder"; REQ-DAT-002, REQ-DAT-003; SRS-DAT-011)

**Context.** A folder project moved to another device (flash drive, manual copy) and opened with **Open folder** lost
every edit, history entry and preset; the same photos came back as new ones.

Root cause, read from the code: `openFolderProject` called `createProjectFromDirectory`, which made a new project id and
an **empty** database and wrote it straight over the folder's `.lumen-db.json`, then re-imported every file. It never
read the existing database. `atomicWriteJSONInDirectory` rotates the current file into `.bak` before every write, so the
next save also destroyed the good `.bak`. Independent of the folder path, `reconnectFolder` treated "unreadable" like
"absent" and seeded a database over a corrupt one.

**Decision.**

1. **Read first.** Opening a folder reads `.lumen-db.json` (falling back to its `.bak`) with a typed result — `ok`
   (main or bak), `missing`, `corrupt` (a file exists, nothing parses). Only `missing` creates a new project.
2. **`ok` loads the database as it is**, keeping its project id, then reconciles with a folder scan. The device-independent
   key is the folder-relative path (`relativePath`; handles, mtimes and OPFS caches are never identity):
   - path found → record untouched, `missing` cleared; thumbnails/previews regenerate lazily from the render signature;
   - path gone, but exactly one unclaimed file has the same name and size → re-linked (a moved folder), still one record;
   - otherwise → kept and flagged `missing` (edits are never dropped);
   - files no record claims → imported as new photos.
     Enhanced `.DNG`s live in browser storage and are never flagged by a folder lookup.
3. **`corrupt` opens nothing and writes nothing**; the user gets a translated notice to restore the file or its `.bak`.
   A database with a newer `schemaVersion` opens read-only (SRS-DAT-004) and nothing is imported into it.
4. **Write safety.** `.lumen-db.foreign.bak` — a verbatim, never-overwritten copy — is written the first time this device
   opens a database it has no stored handle for. A pre-migration `.lumen-db.v1.bak` is kept as before. The `.bak` rotation
   skips a write that would replace a populated backup with an empty or unreadable database. `reconnectFolder` seeds a
   database only when the folder truly has none.
5. The result is summarised to the user ("Restored N photos (X with edits), M new, K missing").
6. Sidecars (`.lumen.json` / `.xmp`) stay a secondary fallback used only when the database is absent.

**Consequences.** No schema change, no new persisted field, frozen v1.3.0 hydrate untouched. Re-linking by name+size is
deliberately conservative: an ambiguous match is left missing instead of guessing. The permanent tests are
`src/app/tests/unit/open-folder-fresh-device.test.ts`, `src/app/tests/unit/reconcile.test.ts` and
`src/core/tests/unit/directory-db.test.ts`.

## Addendum — derived assets are rebuilt (2026-09-30)

The database is the source of truth for what a project _is_, but thumbnails, previews and the RAW linear caches are derived
data that live in **this browser's** storage, keyed by project id, not in the folder. A folder moved to another device (or
opened after the browser's storage was cleared) arrives with photos and edits but with none of them, and the signatures the
database recorded (`thumbSigs`) name files that do not exist here. The Library's lazy regeneration only runs when the record's
signature is _ahead_ of the recorded one, so nothing ever repaired it: the grid, filmstrip and Navigator stayed on
placeholders, and every RAW opened cold in Develop.

`rebuildMissingAssets` (`shared/services/catalog/services/rebuild-assets.service.ts`) runs after an Open folder restore and
after opening a recent project. One file lookup per photo finds those with no thumbnail for their recorded generation. A photo
whose recorded generation is missing but whose unedited one exists is pointed at the unedited one; a photo with neither has its
thumbnails and preview made from the original (a RAW's embedded JPEG, so it is fast), its recorded generation is reset to the
unedited one, and the lazy regeneration then paints the edits over it. Progress and a cancel are in the status bar. On devices
that are not constrained it then starts the ADR-0028 warm-up of the RAWs, so the edited look and warm Develop opens follow. It
never writes to the folder or changes an edit: the only persisted change is the `thumbSigs` of the photos it repaired.
`useThumbnail` also no longer blanks a tile while a newer generation is being resolved.

A RAW's edited look can only be drawn from its linear source (ADR-0023/0024), which needs a full decode (~3 s each). Until then
its rebuilt thumbnail is the unedited camera JPEG, which is misleading for a photo that carries edits. So the warm-up after a
rebuild goes edited RAWs first, and warms them on every device, constrained ones included (only the unedited RAWs are left to
devices that can afford it). Measured on a project with two edited RAWs and one edited JPEG, caches wiped and the project
reopened: the JPEG shows its edit from the first frame; the edited RAWs settle onto their edited look after 5–12 s (before: 33 s
or more, in import order, and never on a constrained device).
