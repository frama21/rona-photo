# ADR-0034 — The product is renamed from LUMEN to RONA, identifiers included, without a migration

**Status:** Accepted · 2026-10-23 (owner decision). Departs from SRS-DAT-007 as it stood ("existing identifiers shall not
change"), which is amended in the same change.

**Context.** The owner renamed the product to **RONA** (Indonesian for the tint or glow of a colour) and chose the full
rename, writing the name in capitals as before, with no migration of existing data. The old name was in 224 files: the UI
catalogues, the PWA manifest and page title, the docs, the code, and the identifiers persisted in users' data.

**Decision.**

1. **Everything is renamed**, text and files: UI strings (en, id), the manifest and titles, README, CHANGELOG, docs and
   ADRs, `package.json` (`RONA`), Docker and Sonar names, comments, tests; and 22 files by name (`rona-mark.tsx`,
   `rona-jpeg.*`, `rona_jpeg.c`, `rona_render.py`, `pv2-rona-*.png`, `docs/assets/brand/rona-*.svg`, ADR-0023's file).
2. **Persisted identifiers change with it, once, with no migration:** the project database and sidecars (`.rona-db.json`,
   `.rona.json`, the `"app": "RONA"` check of a sidecar), `rona-store` and the other localStorage/sessionStorage keys,
   the shard marker, cache names, and the camera profile ids `rona-color` / `rona-neutral`. The linear cache's magic
   becomes `RONA-LIN1` (nine bytes, as before).
3. **Kept on purpose:** the Firebase Hosting site id in `firebase.json` (`sastrala-lumen`), an external resource that
   the rename would cut off from its deploys, and a filesystem path in a test (`/tmp/…-lumen-photo/…`).
4. _SUPERSEDED 2026-10-24 by ADR-0035 (new mark, outlined wordmark, regenerated brand files without C2PA)._
   **The wordmark is redrawn** as R-O-N-A with the same stroke geometry (`LETTERS`, `WORDMARK_WIDTH`), in the component
   and in the four brand SVGs; the mark (two rings) is unchanged. The SVGs carry an embedded Content Credentials (C2PA)
   manifest signed over their old content: it no longer matches and should be regenerated or dropped when the brand
   files are next produced.

**Consequences.**

- **Existing data is not read.** A folder project holding `.lumen-db.json` opens as a folder without a project; sidecars
  named `.lumen.json` are ignored; saved preferences, recent projects and caches (browser storage) start empty; a photo
  whose database named `lumen-neutral` falls back to the default profile (`clampEditSettings`), and `lumen-color` with
  it. The original photos are untouched. Renaming the files by hand (`.lumen-db.json` → `.rona-db.json`, `.lumen.json` →
  `.rona.json`) restores a folder project, except for the profile ids inside it.
- The v1.3.0 ↔ v2 compatibility promise (frozen hydrate, ADR-0008) now holds for the data format but not for the file
  names. `tests/compat` keeps its fixtures; only the digest of the sharded database changed (`metaSha`, because the
  shard marker is in it; the image chunks' digests are identical).
- **Not changed and not changeable from the code:** the screenshots in `public/screenshots` (the install dialog's images)
  still show the old name, and so does the repository's folder name and remote. _Addendum 2026-10-24: the remote is now
  `git@github.com:frama21/rona-photo.git` and the working folder `rona-photo`; the screenshots still show the old
  identity._
- From here on SRS-DAT-007 applies to the new names.
