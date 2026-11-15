# ADR-0041 — "Copy diagnostic info" also in Settings ▸ About (amended: the review dialog is back)

**Status:** Amended · 2026-11-15. The first version removed the review dialog of SRS-FTR-040/041; a feature that existed
before is not removed, so the dialog (module `diagnostics`, modal id `diagnostics`, store flag `diagnosticsOpen`) is back.
The Help menu has "Keyboard shortcuts", "Copy diagnostics" and "About RONA" (the suite's two items plus this one), and the
Settings ▸ About "Copy diagnostic info" button opens the same dialog (a second path). The text below is the first
decision, kept as history.

**Context.** RONA's Help menu held "Keyboard shortcuts", "Copy diagnostics" (a dialog that showed the bundle, copied on a
second click) and "About". The suite's TopBar has exactly two Help items, "Keyboard shortcuts" and "About RONA", and the
SettingsDialog About section ends with a "Copy diagnostic info" button.

**Decision.**

- The Help menu has "Keyboard shortcuts" (with the `?` key, which now opens the shortcuts reference) and "About RONA".
- Settings ▸ About has an outlined, small "Copy diagnostic info" button with a copy icon, under the privacy sentences. One
  click builds the same local bundle and copies it; a toast says "Diagnostic info copied" (or that copying failed). Nothing
  is sent anywhere and nothing is copied without the click, so the privacy promise of SRS-FTR-040 holds; only the
  intermediate review step is gone.
- The bundle code moved from `modules/diagnostics` to the shared service `shared/services/diagnostics` (modules may not
  import each other); the diagnostics dialog module, its modal id and its store flag are removed.

**Consequences.** One less dialog and store flag. Users no longer read the bundle before copying it; the contents are
unchanged and still limited to allowed fields (no file names, paths, photos or metadata). SRS/Test-Plan wording about the
dialog (TC-134) should read "Settings ▸ About" from now on.
