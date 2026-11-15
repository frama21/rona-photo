# ADR-0039 — Suite accent picker, fill tokens, danger fill and catalogue shortcuts

**Status:** Accepted · 2026-11-14 (owner decisions for the creative-suite design system, workspace Notion hub row E1-6).
Supersedes ADR-0035 decision 4 (Ember as one of five accents, with a tuned `#B9471B` / `#FF8F5E` UI accent). The mark, the
palette and the generator stay as ADR-0035 decided.

**Context.** The design guide (`design-system/`, ADR-0037) gives each app one logo colour and asks for the same
interaction rules across RONA, NATA and KALA. RONA's old picker had five colours and used the logo colour only
partly, with a separate dark-on-light accent.

**Decision.**

- **Picker.** The accent has three choices, the suite logo colours: ember `#E5533D` (RONA, the default), teal
  `#14B8A6` (NATA) and blue `#3B82F6` (KALA). The ids are `ember`, `teal` and `blue`. A stored `violet`, `emerald`,
  `rose` or unknown id loads as `ember`; a stored `blue` stays `blue` but now means the suite blue. No data migration.
- **Four tokens per accent.**
  - `--accent`: the logo colour, for identity marks, the selection dot and progress.
  - `--accent-fill`: a darker fill (`#CB4936`, `#0E8376`, `#3472D8`) under white text, for primary buttons, badges and
    the active switch. `--on-accent` is `#FFFFFF` (4.5:1 or more on every fill).
  - `--accent-strong`: accent text, icons and lines (4.5:1 on surface-1 and surface-2, never on surface-3).
  - `--accent-soft`: the tint of a selected row.
- **Danger fill.** A destructive button is `--danger-fill` (`#C62A3A`) with `--on-danger-fill` (`#FFFFFF`, 5.5:1);
  `--danger` stays for error text and icons. A destructive confirm says what it does (a verb and the trash icon).
- **Hover.** A primary or danger button darkens its fill by mixing 8% black into the background
  (`color-mix(in srgb, <fill> 92%, black)`); no `filter`, so the white text keeps its contrast.
- **Other tokens.** `--radius-xs` 4 px, the `--z-*` stacking scale (base 0, sticky 10, panel 20, sheet 30, dialog 40,
  popover 50, toast 60), Inter feature `cv11`, and one lucide stroke weight of 1.75.
- **Catalogue shortcuts**: the suite's Shift+1–5 rate, Shift+0 clears and Shift+6–9 label red, yellow, green and blue,
  P picks and X rejects, and pressing the same mark again removes it. RONA keeps its bare 1–5 and 6–9 as well (the same
  actions, a second path), `0` for the purple label in Library and `U` to unflag; features that existed before are not
  removed. Digits are matched by `KeyboardEvent.code` (the numpad counts as the same key).

**Consequences.**

- **Preferences.** `PREFS_VERSION` is 4. The migration gives a remapped digit its `code`, turns a US shifted symbol back into
  its digit and drops remaps of the two removed actions; legacy string overrides are kept as they were.
- **Contrast guard.** `scripts/check-contrast.mjs` checks white on every fill, strong on surface-1 and surface-2, the fill as a
  graphic and white on the danger fill. The logo colours are not checked as graphics: on light surfaces teal is 2.4:1
  and ember 3.0:1, so a selection also draws a 2 px strong line and every control has a label. A danger fill on dark
  surfaces is 2.8:1 as a shape, which its label and icon cover.
- **Docs and tests.** SRS-DSN-005 and SRS-CTL-017 describe the new picker and shortcuts. Tests that pressed `1`–`5` press
  `Shift+1`–`Shift+5`; the compat corpus loads a retired accent as ember.
