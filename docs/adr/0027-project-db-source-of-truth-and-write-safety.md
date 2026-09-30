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
